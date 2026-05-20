export type MessageRole = 'user' | 'assistant'

export interface Message {
  id: string
  role: MessageRole
  text: string
  /** Original input including unresolved @-mentions; assistant messages leave this undefined. */
  raw?: string
  pending?: boolean
  error?: string
  toolNotice?: boolean
  createdAt: number
}

export interface Session {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  messages: Message[]
}

export interface SessionIndexEntry {
  id: string
  title: string
  updatedAt: number
}
