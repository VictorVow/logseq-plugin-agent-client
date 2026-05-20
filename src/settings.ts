import type { SettingSchemaDesc } from '@logseq/libs/dist/LSPlugin.user'

export const PLUGIN_ID = 'logseq-agent-client'

export const DEFAULT_PANE_WIDTH = 480
export const MIN_PANE_WIDTH = 300
export const MAX_PANE_WIDTH = 1200

export const settingsSchema: SettingSchemaDesc[] = [
  {
    key: 'acpSidecarUrl',
    type: 'string',
    default: 'ws://127.0.0.1:8765',
    title: 'ACP sidecar URL',
    description:
      'WebSocket URL of the local sidecar that bridges to claude-agent-acp. See sidecar/README.md.',
  },
  {
    key: 'paneWidth',
    type: 'number',
    default: DEFAULT_PANE_WIDTH,
    title: 'Pane width (px)',
    description: 'Width of the agent pane. Drag the left edge to resize.',
  },
  {
    key: 'mentionMaxChars',
    type: 'number',
    default: 4000,
    title: 'Mention expansion size (chars)',
    description:
      'Maximum characters of content to inline per @-mention before sending.',
  },
  {
    key: 'systemPrompt',
    type: 'string',
    default: '',
    title: 'System prompt',
    description: 'Optional system message prepended to every conversation.',
  },
]

export interface AgentSettings {
  acpSidecarUrl: string
  paneWidth: number
  mentionMaxChars: number
  systemPrompt: string
}

export const readSettings = (): AgentSettings => {
  const raw = (logseq.settings ?? {}) as Partial<AgentSettings>
  return {
    acpSidecarUrl: raw.acpSidecarUrl ?? 'ws://127.0.0.1:8765',
    paneWidth: raw.paneWidth ?? DEFAULT_PANE_WIDTH,
    mentionMaxChars: raw.mentionMaxChars ?? 4000,
    systemPrompt: raw.systemPrompt ?? '',
  }
}
