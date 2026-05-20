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

export type StreamEvent =
  | { type: 'text-delta'; delta: string }
  | { type: 'tool-call'; id: string; name: string }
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
