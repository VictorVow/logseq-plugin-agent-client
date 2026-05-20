import '@logseq/libs'

import { registerCommands } from './commands'
import { applyLayout, applyWidth, setupPaneMessageBridge } from './pane'
import { settingsSchema } from './settings'

const main = async () => {
  logseq.useSettingsSchema(settingsSchema)

  // Pre-apply layout so the iframe has its target size before it's shown.
  applyLayout()

  registerCommands()
  setupPaneMessageBridge()

  logseq.onSettingsChanged((next, prev) => {
    if (
      next.paneWidth !== prev.paneWidth &&
      typeof next.paneWidth === 'number'
    ) {
      applyWidth(next.paneWidth)
    }
    if (next.floatingMode !== prev.floatingMode) {
      applyLayout()
    }
    if (next.floatingBounds !== prev.floatingBounds) {
      applyLayout()
    }
  })

  await import('./renderer/main')
}

logseq.ready(main).catch(console.error)
