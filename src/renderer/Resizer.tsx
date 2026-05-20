import { useCallback, useEffect, useRef } from 'react'

import { sendResizeCommit, sendResizeLive } from './paneBridge'
import { useSettings } from './state/SettingsContext'

const MIN = 300
const MAX = 1200

export const Resizer = () => {
  const settings = useSettings()
  const dragging = useRef(false)
  const startX = useRef(0)
  const startWidth = useRef(0)

  const onMouseMove = useCallback((ev: MouseEvent) => {
    if (!dragging.current) return
    const dx = ev.clientX - startX.current
    // The pane is anchored to the right edge — dragging left grows it.
    const next = Math.max(
      MIN,
      Math.min(MAX, Math.round(startWidth.current - dx)),
    )
    sendResizeLive(next)
  }, [])

  const onMouseUp = useCallback(
    (ev: MouseEvent) => {
      if (!dragging.current) return
      dragging.current = false
      document.body.style.cursor = ''
      document.removeEventListener('mousemove', onMouseMove)
      document.removeEventListener('mouseup', onMouseUp)
      const dx = ev.clientX - startX.current
      const next = Math.max(
        MIN,
        Math.min(MAX, Math.round(startWidth.current - dx)),
      )
      sendResizeCommit(next)
    },
    [onMouseMove],
  )

  const onMouseDown = (ev: React.MouseEvent) => {
    ev.preventDefault()
    dragging.current = true
    startX.current = ev.clientX
    startWidth.current = settings.paneWidth
    document.body.style.cursor = 'col-resize'
    document.addEventListener('mousemove', onMouseMove)
    document.addEventListener('mouseup', onMouseUp)
  }

  useEffect(() => {
    return () => {
      document.removeEventListener('mousemove', onMouseMove)
      document.removeEventListener('mouseup', onMouseUp)
    }
  }, [onMouseMove, onMouseUp])

  return (
    <div
      className="agent-resizer"
      onMouseDown={onMouseDown}
      aria-label="Resize pane"
      role="separator"
    />
  )
}
