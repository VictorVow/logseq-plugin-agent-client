import {
  MAX_PANE_WIDTH,
  MIN_PANE_WIDTH,
  PLUGIN_ID,
  readSettings,
} from './settings'

const STYLE_KEY = `${PLUGIN_ID}-pane`
const BODY_CLASS = `${PLUGIN_ID}-open`

const buildPaneCss = (width: number) => {
  const wrapperId = `${PLUGIN_ID}_lsp_main`
  return `
    body.${BODY_CLASS} { display: flex !important; flex-direction: row !important; }
    body.${BODY_CLASS} > div#root { flex: 1 1 auto !important; min-width: 0 !important; }
    body.${BODY_CLASS} > div#${wrapperId} {
      flex: 0 0 ${width}px !important;
      order: 1;
      pointer-events: none;
    }
    body.${BODY_CLASS} > div#${wrapperId} > iframe {
      pointer-events: auto !important;
      border: none !important;
      width: 100% !important;
      height: 100% !important;
    }
  `
}

const applyInlineStyle = (width: number) => {
  logseq.setMainUIInlineStyle({
    position: 'fixed',
    top: '0',
    right: '0',
    zIndex: '11',
    width: `${width}px`,
    height: '100vh',
  })
}

const setBodyClass = (open: boolean) => {
  const cls = BODY_CLASS
  const body = top?.document.body
  if (!body) return
  if (open) body.classList.add(cls)
  else body.classList.remove(cls)
}

let isOpen = false

export const clampWidth = (px: number) =>
  Math.max(MIN_PANE_WIDTH, Math.min(MAX_PANE_WIDTH, Math.round(px)))

export const applyWidth = (width: number) => {
  const clamped = clampWidth(width)
  logseq.provideStyle({ key: STYLE_KEY, style: buildPaneCss(clamped) })
  applyInlineStyle(clamped)
}

export const persistWidth = (width: number) => {
  logseq.updateSettings({ paneWidth: clampWidth(width) })
}

export const openPane = () => {
  const { paneWidth } = readSettings()
  applyWidth(paneWidth)
  setBodyClass(true)
  isOpen = true
  logseq.showMainUI({ autoFocus: true })
}

export const closePane = () => {
  setBodyClass(false)
  isOpen = false
  logseq.hideMainUI({ restoreEditingCursor: true })
}

export const togglePane = () => {
  if (isOpen) closePane()
  else openPane()
}

interface IncomingPaneMessage {
  source: typeof PLUGIN_ID
  kind: 'resize-live' | 'resize-commit' | 'close'
  width?: number
}

interface OutgoingPaneMessage {
  source: typeof PLUGIN_ID
  kind: 'prefill'
  text: string
}

const isPaneMessage = (data: unknown): data is IncomingPaneMessage => {
  if (typeof data !== 'object' || data === null) return false
  const obj = data as Record<string, unknown>
  return obj.source === PLUGIN_ID && typeof obj.kind === 'string'
}

export const setupPaneMessageBridge = () => {
  window.addEventListener('message', (ev) => {
    if (!isPaneMessage(ev.data)) return
    if (ev.data.kind === 'resize-live' && typeof ev.data.width === 'number') {
      applyWidth(ev.data.width)
    } else if (
      ev.data.kind === 'resize-commit' &&
      typeof ev.data.width === 'number'
    ) {
      persistWidth(ev.data.width)
    } else if (ev.data.kind === 'close') {
      closePane()
    }
  })
}

const findRendererWindow = (): Window | null => {
  const ifr = top?.document.getElementById(
    `${PLUGIN_ID}_iframe`,
  ) as HTMLIFrameElement | null
  return ifr?.contentWindow ?? null
}

export const postToRenderer = (text: string) => {
  const win = findRendererWindow()
  if (!win) return
  const payload: OutgoingPaneMessage = {
    source: PLUGIN_ID,
    kind: 'prefill',
    text,
  }
  win.postMessage(payload, '*')
}
