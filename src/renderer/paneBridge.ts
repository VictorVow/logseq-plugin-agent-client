import { PLUGIN_ID } from '../settings'

interface OutgoingMessage {
  source: typeof PLUGIN_ID
  kind: 'resize-live' | 'resize-commit' | 'close'
  width?: number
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
