import '@logseq/libs'

import { registerCommands } from './commands'
import { applyWidth, setupPaneMessageBridge } from './pane'
import { readSettings, settingsSchema } from './settings'

const main = async () => {
  logseq.useSettingsSchema(settingsSchema)

  // Pre-apply width so the iframe has its target size before it's shown.
  applyWidth(readSettings().paneWidth)

  registerCommands()
  setupPaneMessageBridge()

  logseq.onSettingsChanged((next, prev) => {
    if (
      next.paneWidth !== prev.paneWidth &&
      typeof next.paneWidth === 'number'
    ) {
      applyWidth(next.paneWidth)
    }
  })

  await import('./renderer/main')
}

logseq.ready(main).catch(console.error)
