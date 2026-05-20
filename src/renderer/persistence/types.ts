import type { ToolCall } from '../providers/types'

export type MessageRole = 'user' | 'assistant'

export interface Message {
  id: string
  role: MessageRole
  text: string
  /** Original input including unresolved @-mentions; assistant messages leave this undefined. */
  raw?: string
  pending?: boolean
  error?: string
  /** Legacy boolean — kept so old stored sessions still render the placeholder. */
  toolNotice?: boolean
  toolCalls?: ToolCall[]
  createdAt: number
}

export interface Session {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  messages: Message[]
  /** Which configured ACP agent this session is talking to (id from AgentSettings.agents). */
  agentId?: string
}

export interface SessionIndexEntry {
  id: string
  title: string
  updatedAt: number
  agentId?: string
}
