import { type AgentSettings, findAgent } from '../../settings'
import { createAcpProvider } from './acp'
import type { Provider } from './types'

export const getProvider = (
  settings: AgentSettings,
  agentId?: string,
): Provider => {
  const agent = findAgent(settings, agentId)
  return createAcpProvider({ ...settings, acpSidecarUrl: agent.url })
}

export type {
  ChatMessage,
  ChatRequest,
  Provider,
  ProviderId,
  StreamEvent,
  ToolCall,
  ToolCallContent,
  ToolCallStatus,
} from './types'
