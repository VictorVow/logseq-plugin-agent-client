import {
  type FloatingBounds,
  MAX_PANE_WIDTH,
  MIN_PANE_WIDTH,
  PLUGIN_ID,
  readSettings,
} from './settings'

const STYLE_KEY = `${PLUGIN_ID}-pane`
const BODY_CLASS = `${PLUGIN_ID}-open`
const FLOATING_BODY_CLASS = `${PLUGIN_ID}-floating`

const buildDockedCss = (width: number) => {
  const wrapperId = `${PLUGIN_ID}_lsp_main`
  return `
    body.${BODY_CLASS}:not(.${FLOATING_BODY_CLASS}) { display: flex !important; flex-direction: row !important; }
    body.${BODY_CLASS}:not(.${FLOATING_BODY_CLASS}) > div#root { flex: 1 1 auto !important; min-width: 0 !important; }
    body.${BODY_CLASS}:not(.${FLOATING_BODY_CLASS}) > div#${wrapperId} {
      flex: 0 0 ${width}px !important;
      order: 1;
      pointer-events: none;
    }
    body.${BODY_CLASS}:not(.${FLOATING_BODY_CLASS}) > div#${wrapperId} > iframe {
      pointer-events: auto !important;
      border: none !important;
      width: 100% !important;
      height: 100% !important;
    }
    body.${BODY_CLASS}.${FLOATING_BODY_CLASS} > div#${wrapperId} > iframe {
      pointer-events: auto !important;
      border: none !important;
      width: 100% !important;
      height: 100% !important;
      border-radius: 10px;
      box-shadow: 0 16px 48px rgba(0, 0, 0, 0.28);
    }
  `
}

const applyDockedStyle = (width: number) => {
  logseq.setMainUIInlineStyle({
    position: 'fixed',
    top: '0',
    right: '0',
    left: 'auto',
    bottom: 'auto',
    zIndex: '11',
    width: `${width}px`,
    height: '100vh',
    borderRadius: '0',
    boxShadow: 'none',
  })
}

const applyFloatingStyle = (b: FloatingBounds) => {
  logseq.setMainUIInlineStyle({
    position: 'fixed',
    top: `${b.y}px`,
    left: `${b.x}px`,
    right: 'auto',
    bottom: 'auto',
    zIndex: '20',
    width: `${b.width}px`,
    height: `${b.height}px`,
    borderRadius: '10px',
    boxShadow: '0 16px 48px rgba(0, 0, 0, 0.28)',
  })
}

const setBodyClasses = (open: boolean, floating: boolean) => {
  const body = top?.document.body
  if (!body) return
  body.classList.toggle(BODY_CLASS, open)
  body.classList.toggle(FLOATING_BODY_CLASS, open && floating)
}

let isOpen = false

export const clampWidth = (px: number) =>
  Math.max(MIN_PANE_WIDTH, Math.min(MAX_PANE_WIDTH, Math.round(px)))

const clampBounds = (b: FloatingBounds): FloatingBounds => {
  const winW = top?.window.innerWidth ?? 1280
  const winH = top?.window.innerHeight ?? 800
  const width = Math.max(320, Math.min(winW, Math.round(b.width)))
  const height = Math.max(240, Math.min(winH, Math.round(b.height)))
  const x = Math.max(0, Math.min(winW - width, Math.round(b.x)))
  const y = Math.max(0, Math.min(winH - height, Math.round(b.y)))
  return { x, y, width, height }
}

export const applyLayout = () => {
  const settings = readSettings()
  logseq.provideStyle({
    key: STYLE_KEY,
    style: buildDockedCss(clampWidth(settings.paneWidth)),
  })
  if (settings.floatingMode) {
    applyFloatingStyle(clampBounds(settings.floatingBounds))
  } else {
    applyDockedStyle(clampWidth(settings.paneWidth))
  }
  setBodyClasses(isOpen, settings.floatingMode)
}

export const applyWidth = (width: number) => {
  const settings = readSettings()
  logseq.provideStyle({
    key: STYLE_KEY,
    style: buildDockedCss(clampWidth(width)),
  })
  if (!settings.floatingMode) applyDockedStyle(clampWidth(width))
}

export const persistWidth = (width: number) => {
  logseq.updateSettings({ paneWidth: clampWidth(width) })
}

export const persistFloatingBounds = (b: FloatingBounds) => {
  logseq.updateSettings({ floatingBounds: JSON.stringify(clampBounds(b)) })
}

export const setFloatingMode = (mode: boolean) => {
  logseq.updateSettings({ floatingMode: mode })
  applyLayout()
}

export const openPane = () => {
  applyLayout()
  isOpen = true
  const settings = readSettings()
  setBodyClasses(true, settings.floatingMode)
  logseq.showMainUI({ autoFocus: true })
}

export const closePane = () => {
  setBodyClasses(false, false)
  isOpen = false
  logseq.hideMainUI({ restoreEditingCursor: true })
}

export const togglePane = () => {
  if (isOpen) closePane()
  else openPane()
}

interface IncomingPaneMessage {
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
    const msg = ev.data
    if (msg.kind === 'resize-live' && typeof msg.width === 'number') {
      applyWidth(msg.width)
    } else if (msg.kind === 'resize-commit' && typeof msg.width === 'number') {
      persistWidth(msg.width)
    } else if (msg.kind === 'close') {
      closePane()
    } else if (msg.kind === 'set-floating' && typeof msg.floating === 'boolean') {
      setFloatingMode(msg.floating)
    } else if (
      (msg.kind === 'float-move-live' || msg.kind === 'float-resize-live') &&
      msg.bounds
    ) {
      applyFloatingStyle(clampBounds(msg.bounds))
    } else if (
      (msg.kind === 'float-move-commit' ||
        msg.kind === 'float-resize-commit') &&
      msg.bounds
    ) {
      const clamped = clampBounds(msg.bounds)
      applyFloatingStyle(clamped)
      persistFloatingBounds(clamped)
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
