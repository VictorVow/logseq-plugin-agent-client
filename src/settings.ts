import type { SettingSchemaDesc } from '@logseq/libs/dist/LSPlugin.user'

export const PLUGIN_ID = 'logseq-agent-client'

export const DEFAULT_PANE_WIDTH = 480
export const MIN_PANE_WIDTH = 300
export const MAX_PANE_WIDTH = 1200

export const DEFAULT_FLOATING_BOUNDS = {
  x: 80,
  y: 80,
  width: 520,
  height: 640,
}

export interface AgentDescriptor {
  id: string
  label: string
  url: string
}

const DEFAULT_AGENTS_JSON = JSON.stringify(
  [{ id: 'claude', label: 'claude-agent-acp', url: 'ws://127.0.0.1:8765' }],
  null,
  2,
)

export const settingsSchema: SettingSchemaDesc[] = [
  {
    key: 'acpSidecarUrl',
    type: 'string',
    default: 'ws://127.0.0.1:8765',
    title: 'ACP sidecar URL (default)',
    description:
      'WebSocket URL of the local sidecar that bridges to claude-agent-acp. Used as a fallback when no multi-agent entry is selected. See sidecar/README.md.',
  },
  {
    key: 'agents',
    type: 'string',
    default: DEFAULT_AGENTS_JSON,
    title: 'Agents (JSON list)',
    description:
      'JSON array of agents, each "{id, label, url}". Exposed in the chat header picker; sessions remember which one they used.',
    inputAs: 'textarea',
  },
  {
    key: 'defaultAgentId',
    type: 'string',
    default: 'claude',
    title: 'Default agent id',
    description: 'Which agent new sessions start with.',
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
  {
    key: 'floatingMode',
    type: 'boolean',
    default: false,
    title: 'Floating window mode',
    description:
      'Detach the pane from the right edge into a draggable floating window. Toggle from the chat header.',
  },
  {
    key: 'floatingBounds',
    type: 'string',
    default: JSON.stringify(DEFAULT_FLOATING_BOUNDS),
    title: 'Floating window bounds',
    description:
      'Stored automatically. Last position and size of the floating window.',
  },
  {
    key: 'virtualised',
    type: 'boolean',
    default: true,
    title: 'Virtualise the message list',
    description:
      'Only mount message bubbles near the viewport. Recommended for long sessions.',
  },
]

export interface FloatingBounds {
  x: number
  y: number
  width: number
  height: number
}

export interface AgentSettings {
  acpSidecarUrl: string
  paneWidth: number
  mentionMaxChars: number
  systemPrompt: string
  agents: AgentDescriptor[]
  defaultAgentId: string
  floatingMode: boolean
  floatingBounds: FloatingBounds
  virtualised: boolean
}

const parseAgents = (raw: unknown, fallbackUrl: string): AgentDescriptor[] => {
  if (typeof raw !== 'string') return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const out: AgentDescriptor[] = []
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue
      const obj = entry as Record<string, unknown>
      if (typeof obj.id !== 'string') continue
      out.push({
        id: obj.id,
        label: typeof obj.label === 'string' ? obj.label : obj.id,
        url: typeof obj.url === 'string' ? obj.url : fallbackUrl,
      })
    }
    return out
  } catch {
    return []
  }
}

const parseBounds = (raw: unknown): FloatingBounds => {
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object') {
        const obj = parsed as Partial<FloatingBounds>
        return {
          x: typeof obj.x === 'number' ? obj.x : DEFAULT_FLOATING_BOUNDS.x,
          y: typeof obj.y === 'number' ? obj.y : DEFAULT_FLOATING_BOUNDS.y,
          width:
            typeof obj.width === 'number'
              ? obj.width
              : DEFAULT_FLOATING_BOUNDS.width,
          height:
            typeof obj.height === 'number'
              ? obj.height
              : DEFAULT_FLOATING_BOUNDS.height,
        }
      }
    } catch {
      /* fall through */
    }
  }
  return { ...DEFAULT_FLOATING_BOUNDS }
}

export const readSettings = (): AgentSettings => {
  const raw = (logseq.settings ?? {}) as Record<string, unknown>
  const acpSidecarUrl =
    typeof raw.acpSidecarUrl === 'string'
      ? raw.acpSidecarUrl
      : 'ws://127.0.0.1:8765'
  let agents = parseAgents(raw.agents, acpSidecarUrl)
  if (agents.length === 0) {
    agents = [{ id: 'default', label: 'Default', url: acpSidecarUrl }]
  }
  const firstAgent = agents[0] as AgentDescriptor
  const defaultAgentId =
    typeof raw.defaultAgentId === 'string' &&
    agents.some((a) => a.id === raw.defaultAgentId)
      ? raw.defaultAgentId
      : firstAgent.id

  return {
    acpSidecarUrl,
    paneWidth:
      typeof raw.paneWidth === 'number' ? raw.paneWidth : DEFAULT_PANE_WIDTH,
    mentionMaxChars:
      typeof raw.mentionMaxChars === 'number' ? raw.mentionMaxChars : 4000,
    systemPrompt: typeof raw.systemPrompt === 'string' ? raw.systemPrompt : '',
    agents,
    defaultAgentId,
    floatingMode: raw.floatingMode === true,
    floatingBounds: parseBounds(raw.floatingBounds),
    virtualised: raw.virtualised !== false,
  }
}

export const findAgent = (
  settings: AgentSettings,
  id: string | undefined,
): AgentDescriptor => {
  const direct = settings.agents.find((a) => a.id === id)
  if (direct) return direct
  const dflt = settings.agents.find((a) => a.id === settings.defaultAgentId)
  if (dflt) return dflt
  return settings.agents[0] as AgentDescriptor
}
