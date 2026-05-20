export type Role = 'system' | 'user' | 'assistant'

export interface ChatMessage {
  role: Role
  content: string
}

export interface ChatRequest {
  messages: ChatMessage[]
  model?: string
  systemPrompt?: string
  signal?: AbortSignal
}

export type ToolCallStatus = 'pending' | 'in_progress' | 'completed' | 'failed'

export interface ToolCallContent {
  type: string
  text?: string
  terminalId?: string
}

export interface ToolCall {
  id: string
  name: string
  kind?: string
  status: ToolCallStatus
  rawInput?: unknown
  rawOutput?: unknown
  content: ToolCallContent[]
  terminal?: string
  terminalId?: string
  /** Monotonic counter assigned on creation so we can interleave with text. */
  seq: number
}

export type StreamEvent =
  | { type: 'text-delta'; delta: string }
  | { type: 'tool-call'; toolCall: ToolCall }
  | { type: 'tool-call-update'; id: string; patch: Partial<ToolCall> }
  | { type: 'terminal-output'; id: string; chunk: string }
  | { type: 'thought'; delta: string }
  | { type: 'done'; usage?: { input?: number; output?: number } }
  | { type: 'error'; message: string }

export type ProviderId = 'acp'

export interface Provider {
  id: ProviderId
  chat(req: ChatRequest): AsyncIterable<StreamEvent>
  dispose?(): Promise<void>
}
