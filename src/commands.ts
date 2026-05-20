import { openPane, postToRenderer, togglePane } from './pane'
import { PLUGIN_ID } from './settings'

const TOOLBAR_KEY = `${PLUGIN_ID}-toolbar`

export const registerCommands = () => {
  logseq.App.registerUIItem('toolbar', {
    key: TOOLBAR_KEY,
    template: `
      <a class="button" data-on-click="agentClientToggle" title="Toggle Agent Client">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
        </svg>
      </a>
    `,
  })

  logseq.provideModel({
    agentClientToggle() {
      togglePane()
    },
  })

  logseq.App.registerCommandPalette(
    {
      key: `${PLUGIN_ID}/toggle`,
      label: 'Agent Client: Toggle pane',
    },
    () => togglePane(),
  )

  logseq.App.registerCommandPalette(
    {
      key: `${PLUGIN_ID}/open`,
      label: 'Agent Client: Open pane',
    },
    () => openPane(),
  )

  logseq.Editor.registerSlashCommand('Ask agent about this block', async () => {
    const block = await logseq.Editor.getCurrentBlock()
    openPane()
    // Give the iframe a tick to mount the React app + register its listener.
    setTimeout(() => postToRenderer(block ? '@here ' : '@page '), 50)
  })
}
