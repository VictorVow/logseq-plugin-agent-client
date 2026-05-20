import {
  createContext,
  type Dispatch,
  type ReactNode,
  useContext,
  useEffect,
  useReducer,
} from 'react'

import { PLUGIN_ID } from '../../settings'
import { loadIndex } from '../persistence/sessions'
import type { Message, Session, SessionIndexEntry } from '../persistence/types'
import type { ToolCall } from '../providers/types'

export interface ChatState {
  sessions: Record<string, Session>
  sessionIndex: SessionIndexEntry[]
  currentSessionId: string | null
  isStreaming: boolean
  /** Cleared after consumption by InputArea. */
  pendingPrefill: string | null
}

export type ChatAction =
  | { type: 'LOAD_INDEX'; payload: SessionIndexEntry[] }
  | { type: 'LOAD_SESSION'; payload: Session }
  | { type: 'NEW_SESSION'; payload: Session }
  | { type: 'SELECT_SESSION'; payload: string }
  | { type: 'APPEND_MESSAGE'; sessionId: string; message: Message }
  | {
      type: 'UPDATE_MESSAGE'
      sessionId: string
      messageId: string
      patch: Partial<Message>
    }
  | {
      type: 'UPSERT_TOOL_CALL'
      sessionId: string
      messageId: string
      toolCall: ToolCall
    }
  | {
      type: 'PATCH_TOOL_CALL'
      sessionId: string
      messageId: string
      toolCallId: string
      patch: Partial<ToolCall>
    }
  | {
      type: 'APPEND_TERMINAL'
      sessionId: string
      messageId: string
      toolCallId: string
      chunk: string
    }
  | { type: 'SET_STREAMING'; value: boolean }
  | { type: 'UPDATE_INDEX_ENTRY'; entry: SessionIndexEntry }
  | { type: 'DELETE_SESSION'; sessionId: string }
  | { type: 'SET_PREFILL'; text: string | null }
  | { type: 'SET_AGENT'; sessionId: string; agentId: string }

const initialState: ChatState = {
  sessions: {},
  sessionIndex: [],
  currentSessionId: null,
  isStreaming: false,
  pendingPrefill: null,
}

const upsertMessage = (session: Session, message: Message): Session => ({
  ...session,
  updatedAt: Date.now(),
  messages: [...session.messages, message],
})

const patchMessage = (
  session: Session,
  messageId: string,
  patch: Partial<Message>,
): Session => ({
  ...session,
  updatedAt: Date.now(),
  messages: session.messages.map((m) =>
    m.id === messageId ? { ...m, ...patch } : m,
  ),
})

const withToolCall = (
  session: Session,
  messageId: string,
  apply: (calls: ToolCall[]) => ToolCall[],
): Session => ({
  ...session,
  updatedAt: Date.now(),
  messages: session.messages.map((m) =>
    m.id === messageId ? { ...m, toolCalls: apply(m.toolCalls ?? []) } : m,
  ),
})

const reducer = (state: ChatState, action: ChatAction): ChatState => {
  switch (action.type) {
    case 'LOAD_INDEX':
      return { ...state, sessionIndex: action.payload }
    case 'LOAD_SESSION':
      return {
        ...state,
        sessions: { ...state.sessions, [action.payload.id]: action.payload },
        currentSessionId: action.payload.id,
      }
    case 'NEW_SESSION':
      return {
        ...state,
        sessions: { ...state.sessions, [action.payload.id]: action.payload },
        currentSessionId: action.payload.id,
        sessionIndex: [
          {
            id: action.payload.id,
            title: action.payload.title,
            updatedAt: action.payload.updatedAt,
            agentId: action.payload.agentId,
          },
          ...state.sessionIndex,
        ],
      }
    case 'SELECT_SESSION':
      return { ...state, currentSessionId: action.payload }
    case 'APPEND_MESSAGE': {
      const session = state.sessions[action.sessionId]
      if (!session) return state
      const next = upsertMessage(session, action.message)
      return {
        ...state,
        sessions: { ...state.sessions, [action.sessionId]: next },
      }
    }
    case 'UPDATE_MESSAGE': {
      const session = state.sessions[action.sessionId]
      if (!session) return state
      const next = patchMessage(session, action.messageId, action.patch)
      return {
        ...state,
        sessions: { ...state.sessions, [action.sessionId]: next },
      }
    }
    case 'UPSERT_TOOL_CALL': {
      const session = state.sessions[action.sessionId]
      if (!session) return state
      const next = withToolCall(session, action.messageId, (calls) => {
        const existing = calls.findIndex((c) => c.id === action.toolCall.id)
        if (existing === -1) return [...calls, action.toolCall]
        const copy = calls.slice()
        copy[existing] = { ...copy[existing], ...action.toolCall }
        return copy
      })
      return {
        ...state,
        sessions: { ...state.sessions, [action.sessionId]: next },
      }
    }
    case 'PATCH_TOOL_CALL': {
      const session = state.sessions[action.sessionId]
      if (!session) return state
      const next = withToolCall(session, action.messageId, (calls) =>
        calls.map((c) =>
          c.id === action.toolCallId ? { ...c, ...action.patch } : c,
        ),
      )
      return {
        ...state,
        sessions: { ...state.sessions, [action.sessionId]: next },
      }
    }
    case 'APPEND_TERMINAL': {
      const session = state.sessions[action.sessionId]
      if (!session) return state
      const next = withToolCall(session, action.messageId, (calls) =>
        calls.map((c) =>
          c.id === action.toolCallId
            ? { ...c, terminal: (c.terminal ?? '') + action.chunk }
            : c,
        ),
      )
      return {
        ...state,
        sessions: { ...state.sessions, [action.sessionId]: next },
      }
    }
    case 'SET_STREAMING':
      return { ...state, isStreaming: action.value }
    case 'UPDATE_INDEX_ENTRY': {
      const without = state.sessionIndex.filter((e) => e.id !== action.entry.id)
      return { ...state, sessionIndex: [action.entry, ...without] }
    }
    case 'DELETE_SESSION': {
      const { [action.sessionId]: _gone, ...rest } = state.sessions
      void _gone
      return {
        ...state,
        sessions: rest,
        sessionIndex: state.sessionIndex.filter(
          (e) => e.id !== action.sessionId,
        ),
        currentSessionId:
          state.currentSessionId === action.sessionId
            ? null
            : state.currentSessionId,
      }
    }
    case 'SET_PREFILL':
      return { ...state, pendingPrefill: action.text }
    case 'SET_AGENT': {
      const session = state.sessions[action.sessionId]
      if (!session) return state
      const next: Session = { ...session, agentId: action.agentId }
      return {
        ...state,
        sessions: { ...state.sessions, [action.sessionId]: next },
      }
    }
    default:
      return state
  }
}

interface ChatContextValue {
  state: ChatState
  dispatch: Dispatch<ChatAction>
}

const ChatContext = createContext<ChatContextValue | null>(null)

export const ChatProvider = ({ children }: { children: ReactNode }) => {
  const [state, dispatch] = useReducer(reducer, initialState)

  useEffect(() => {
    loadIndex()
      .then((idx) => dispatch({ type: 'LOAD_INDEX', payload: idx }))
      .catch((err) =>
        console.warn('[agent-client] failed to load session index', err),
      )
  }, [])

  useEffect(() => {
    const handler = (ev: MessageEvent) => {
      const data = ev.data as {
        source?: string
        kind?: string
        text?: string
      } | null
      if (!data || data.source !== PLUGIN_ID) return
      if (data.kind === 'prefill' && typeof data.text === 'string') {
        dispatch({ type: 'SET_PREFILL', text: data.text })
      }
    }
    window.addEventListener('message', handler)
    return () => window.removeEventListener('message', handler)
  }, [])

  return (
    <ChatContext.Provider value={{ state, dispatch }}>
      {children}
    </ChatContext.Provider>
  )
}

export const useChatState = (): ChatContextValue => {
  const ctx = useContext(ChatContext)
  if (!ctx) throw new Error('useChatState must be used inside <ChatProvider>')
  return ctx
}
