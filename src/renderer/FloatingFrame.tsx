import { type ReactNode, useCallback, useEffect, useRef } from 'react'

import type { FloatingBounds } from '../settings'
import {
  sendFloatMoveCommit,
  sendFloatMoveLive,
  sendFloatResizeCommit,
  sendFloatResizeLive,
} from './paneBridge'
import { useSettings } from './state/SettingsContext'

interface Props {
  /** The drag-handle element ref (the chat header).  */
  dragHandleRef: React.RefObject<HTMLElement | null>
  children: ReactNode
}

type Edge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

export const FloatingFrame = ({ dragHandleRef, children }: Props) => {
  const settings = useSettings()
  const startRef = useRef<{
    x: number
    y: number
    bounds: FloatingBounds
  } | null>(null)

  // Drag to move via the title bar.
  useEffect(() => {
    const handle = dragHandleRef.current
    if (!handle) return
    if (!settings.floatingMode) return

    const onMouseDown = (ev: MouseEvent) => {
      if ((ev.target as HTMLElement).closest('button, input, textarea, select'))
        return
      ev.preventDefault()
      startRef.current = {
        x: ev.screenX,
        y: ev.screenY,
        bounds: { ...settings.floatingBounds },
      }
      const onMove = (e: MouseEvent) => {
        const s = startRef.current
        if (!s) return
        const dx = e.screenX - s.x
        const dy = e.screenY - s.y
        const next: FloatingBounds = {
          x: s.bounds.x + dx,
          y: s.bounds.y + dy,
          width: s.bounds.width,
          height: s.bounds.height,
        }
        sendFloatMoveLive(next)
      }
      const onUp = (e: MouseEvent) => {
        document.removeEventListener('mousemove', onMove)
        document.removeEventListener('mouseup', onUp)
        const s = startRef.current
        startRef.current = null
        if (!s) return
        const dx = e.screenX - s.x
        const dy = e.screenY - s.y
        sendFloatMoveCommit({
          x: s.bounds.x + dx,
          y: s.bounds.y + dy,
          width: s.bounds.width,
          height: s.bounds.height,
        })
      }
      document.addEventListener('mousemove', onMove)
      document.addEventListener('mouseup', onUp)
    }

    handle.addEventListener('mousedown', onMouseDown)
    return () => handle.removeEventListener('mousedown', onMouseDown)
  }, [dragHandleRef, settings.floatingMode, settings.floatingBounds])

  const startResize = useCallback(
    (edge: Edge) => (ev: React.MouseEvent) => {
      ev.preventDefault()
      ev.stopPropagation()
      const start = {
        x: ev.screenX,
        y: ev.screenY,
        bounds: { ...settings.floatingBounds },
      }
      const onMove = (e: MouseEvent) => {
        const dx = e.screenX - start.x
        const dy = e.screenY - start.y
        const next: FloatingBounds = { ...start.bounds }
        if (edge.includes('e')) next.width = start.bounds.width + dx
        if (edge.includes('s')) next.height = start.bounds.height + dy
        if (edge.includes('w')) {
          next.x = start.bounds.x + dx
          next.width = start.bounds.width - dx
        }
        if (edge.includes('n')) {
          next.y = start.bounds.y + dy
          next.height = start.bounds.height - dy
        }
        sendFloatResizeLive(next)
      }
      const onUp = (e: MouseEvent) => {
        document.removeEventListener('mousemove', onMove)
        document.removeEventListener('mouseup', onUp)
        const dx = e.screenX - start.x
        const dy = e.screenY - start.y
        const next: FloatingBounds = { ...start.bounds }
        if (edge.includes('e')) next.width = start.bounds.width + dx
        if (edge.includes('s')) next.height = start.bounds.height + dy
        if (edge.includes('w')) {
          next.x = start.bounds.x + dx
          next.width = start.bounds.width - dx
        }
        if (edge.includes('n')) {
          next.y = start.bounds.y + dy
          next.height = start.bounds.height - dy
        }
        sendFloatResizeCommit(next)
      }
      document.addEventListener('mousemove', onMove)
      document.addEventListener('mouseup', onUp)
    },
    [settings.floatingBounds],
  )

  if (!settings.floatingMode) return <>{children}</>

  return (
    <div className="agent-floating">
      {children}
      <div
        className="agent-floating__edge agent-floating__edge--n"
        onMouseDown={startResize('n')}
      />
      <div
        className="agent-floating__edge agent-floating__edge--s"
        onMouseDown={startResize('s')}
      />
      <div
        className="agent-floating__edge agent-floating__edge--e"
        onMouseDown={startResize('e')}
      />
      <div
        className="agent-floating__edge agent-floating__edge--w"
        onMouseDown={startResize('w')}
      />
      <div
        className="agent-floating__edge agent-floating__edge--ne"
        onMouseDown={startResize('ne')}
      />
      <div
        className="agent-floating__edge agent-floating__edge--nw"
        onMouseDown={startResize('nw')}
      />
      <div
        className="agent-floating__edge agent-floating__edge--se"
        onMouseDown={startResize('se')}
      />
      <div
        className="agent-floating__edge agent-floating__edge--sw"
        onMouseDown={startResize('sw')}
      />
    </div>
  )
}
