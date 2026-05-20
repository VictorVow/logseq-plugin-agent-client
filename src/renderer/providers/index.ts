import type { AgentSettings } from '../../settings'
import { createAcpProvider } from './acp'
import type { Provider } from './types'

export const getProvider = (settings: AgentSettings): Provider =>
  createAcpProvider(settings)

export type {
  ChatMessage,
  ChatRequest,
  Provider,
  ProviderId,
  StreamEvent,
} from './types'
