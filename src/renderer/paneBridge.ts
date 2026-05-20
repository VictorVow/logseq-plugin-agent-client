import type { FloatingBounds } from '../settings'
import { PLUGIN_ID } from '../settings'

interface OutgoingMessage {
  source: typeof PLUGIN_ID
  kind:
    | 'resize-live'
    | 'resize-commit'
    | 'close'
    | 'set-floating'
    | 'float-move-live'
    | 'float-move-commit'
    | 'float-resize-live'
    | 'float-resize-commit'
  width?: number
  floating?: boolean
  bounds?: FloatingBounds
}

const post = (msg: Omit<OutgoingMessage, 'source'>) => {
  const payload: OutgoingMessage = { source: PLUGIN_ID, ...msg }
  window.parent.postMessage(payload, '*')
}

export const sendResizeLive = (width: number) =>
  post({ kind: 'resize-live', width })
export const sendResizeCommit = (width: number) =>
  post({ kind: 'resize-commit', width })
export const sendClose = () => post({ kind: 'close' })
export const sendSetFloating = (floating: boolean) =>
  post({ kind: 'set-floating', floating })
export const sendFloatMoveLive = (bounds: FloatingBounds) =>
  post({ kind: 'float-move-live', bounds })
export const sendFloatMoveCommit = (bounds: FloatingBounds) =>
  post({ kind: 'float-move-commit', bounds })
export const sendFloatResizeLive = (bounds: FloatingBounds) =>
  post({ kind: 'float-resize-live', bounds })
export const sendFloatResizeCommit = (bounds: FloatingBounds) =>
  post({ kind: 'float-resize-commit', bounds })
