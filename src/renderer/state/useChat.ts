import { useCallback, useRef } from 'react'

import { resolveMentions } from '../mentions/resolver'
import {
  loadSession,
  deleteSession as removeSession,
  saveSession,
} from '../persistence/sessions'
import type { Message, Session } from '../persistence/types'
import { getProvider } from '../providers'
import type { ChatMessage } from '../providers/types'
import { useChatState } from './ChatContext'
import { useSettings } from './SettingsContext'

const uid = () =>
  crypto.randomUUID?.() ??
  `${Date.now()}-${Math.random().toString(16).slice(2)}`

const titleFor = (text: string) => {
  const trimmed = text.replace(/\s+/g, ' ').trim()
  return trimmed.length > 40
    ? `${trimmed.slice(0, 40)}…`
    : trimmed || 'New chat'
}

export const useChat = () => {
  const settings = useSettings()
  const { state, dispatch } = useChatState()
  const abortRef = useRef<AbortController | null>(null)

  const persist = useCallback(async (session: Session) => {
    try {
      await saveSession(session)
    } catch (err) {
      console.warn('[agent-client] saveSession failed', err)
    }
  }, [])

  const newSession = useCallback((): Session => {
    const now = Date.now()
    const session: Session = {
      id: uid(),
      title: 'New chat',
      createdAt: now,
      updatedAt: now,
      messages: [],
      agentId: settings.defaultAgentId,
    }
    dispatch({ type: 'NEW_SESSION', payload: session })
    return session
  }, [dispatch, settings.defaultAgentId])

  const selectSession = useCallback(
    async (id: string) => {
      if (state.sessions[id]) {
        dispatch({ type: 'SELECT_SESSION', payload: id })
        return
      }
      const loaded = await loadSession(id)
      if (loaded) dispatch({ type: 'LOAD_SESSION', payload: loaded })
    },
    [state.sessions, dispatch],
  )

  const deleteSession = useCallback(
    async (id: string) => {
      await removeSession(id)
      dispatch({ type: 'DELETE_SESSION', sessionId: id })
    },
    [dispatch],
  )

  const setAgentForCurrentSession = useCallback(
    (agentId: string) => {
      const sid = state.currentSessionId
      if (!sid) return
      dispatch({ type: 'SET_AGENT', sessionId: sid, agentId })
      const session = state.sessions[sid]
      if (session) void persist({ ...session, agentId })
    },
    [state.currentSessionId, state.sessions, dispatch, persist],
  )

  const forkFromMessage = useCallback(
    (messageId: string): Session | null => {
      const sid = state.currentSessionId
      if (!sid) return null
      const session = state.sessions[sid]
      if (!session) return null
      const idx = session.messages.findIndex((m) => m.id === messageId)
      if (idx === -1) return null
      const now = Date.now()
      const forked: Session = {
        id: uid(),
        title: `${session.title} (fork)`,
        createdAt: now,
        updatedAt: now,
        agentId: session.agentId,
        messages: session.messages.slice(0, idx + 1).map((m) => ({ ...m })),
      }
      dispatch({ type: 'NEW_SESSION', payload: forked })
      void persist(forked)
      return forked
    },
    [state.currentSessionId, state.sessions, dispatch, persist],
  )

  const cancel = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    dispatch({ type: 'SET_STREAMING', value: false })
  }, [dispatch])

  const send = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim()
      if (!trimmed || state.isStreaming) return

      let sessionId = state.currentSessionId
      let session = sessionId ? state.sessions[sessionId] : undefined
      if (!session) {
        session = newSession()
        sessionId = session.id
      }
      const sid = sessionId as string

      const userMessage: Message = {
        id: uid(),
        role: 'user',
        text: trimmed,
        raw: trimmed,
        createdAt: Date.now(),
      }
      dispatch({ type: 'APPEND_MESSAGE', sessionId: sid, message: userMessage })

      const assistantId = uid()
      const assistant: Message = {
        id: assistantId,
        role: 'assistant',
        text: '',
        pending: true,
        toolCalls: [],
        createdAt: Date.now(),
      }
      dispatch({ type: 'APPEND_MESSAGE', sessionId: sid, message: assistant })
      dispatch({ type: 'SET_STREAMING', value: true })

      const titleNext =
        session.messages.length === 0 ? titleFor(trimmed) : session.title

      const expandedPrompt = await resolveMentions(
        trimmed,
        settings.mentionMaxChars,
      )
      const provider = getProvider(settings, session.agentId)
      const history: ChatMessage[] = session.messages
        .filter((m) => !m.pending && !m.error)
        .map((m) => ({
          role: m.role,
          content: m.role === 'user' ? (m.raw ?? m.text) : m.text,
        }))
      const turnMessages: ChatMessage[] = [
        ...history,
        { role: 'user', content: expandedPrompt },
      ]

      const controller = new AbortController()
      abortRef.current = controller

      let accumulated = ''
      const localToolCalls: Record<
        string,
        import('../providers/types').ToolCall
      > = {}
      try {
        for await (const ev of provider.chat({
          messages: turnMessages,
          systemPrompt: settings.systemPrompt || undefined,
          signal: controller.signal,
        })) {
          if (ev.type === 'text-delta') {
            accumulated += ev.delta
            dispatch({
              type: 'UPDATE_MESSAGE',
              sessionId: sid,
              messageId: assistantId,
              patch: { text: accumulated },
            })
          } else if (ev.type === 'tool-call') {
            localToolCalls[ev.toolCall.id] = ev.toolCall
            dispatch({
              type: 'UPSERT_TOOL_CALL',
              sessionId: sid,
              messageId: assistantId,
              toolCall: ev.toolCall,
            })
          } else if (ev.type === 'tool-call-update') {
            const existing = localToolCalls[ev.id]
            if (existing) {
              localToolCalls[ev.id] = { ...existing, ...ev.patch }
            }
            dispatch({
              type: 'PATCH_TOOL_CALL',
              sessionId: sid,
              messageId: assistantId,
              toolCallId: ev.id,
              patch: ev.patch,
            })
          } else if (ev.type === 'terminal-output') {
            const existing = localToolCalls[ev.id]
            if (existing) {
              existing.terminal = (existing.terminal ?? '') + ev.chunk
            }
            dispatch({
              type: 'APPEND_TERMINAL',
              sessionId: sid,
              messageId: assistantId,
              toolCallId: ev.id,
              chunk: ev.chunk,
            })
          } else if (ev.type === 'thought') {
            // Surface thoughts as a synthetic tool call so users can fold them.
            const id = 'thought'
            const prior = localToolCalls[id]
            const text = (prior?.content[0]?.text ?? '') + ev.delta
            const next: import('../providers/types').ToolCall = {
              id,
              name: 'Thinking',
              kind: 'think',
              status: 'in_progress',
              content: [{ type: 'content', text }],
              seq: prior?.seq ?? Number.MAX_SAFE_INTEGER,
            }
            localToolCalls[id] = next
            dispatch({
              type: 'UPSERT_TOOL_CALL',
              sessionId: sid,
              messageId: assistantId,
              toolCall: next,
            })
          } else if (ev.type === 'error') {
            dispatch({
              type: 'UPDATE_MESSAGE',
              sessionId: sid,
              messageId: assistantId,
              patch: { pending: false, error: ev.message },
            })
            break
          } else if (ev.type === 'done') {
            dispatch({
              type: 'UPDATE_MESSAGE',
              sessionId: sid,
              messageId: assistantId,
              patch: { pending: false, toolNotice: false },
            })
            break
          }
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          dispatch({
            type: 'UPDATE_MESSAGE',
            sessionId: sid,
            messageId: assistantId,
            patch: { pending: false, error: (err as Error).message },
          })
        }
      } finally {
        dispatch({ type: 'SET_STREAMING', value: false })
        abortRef.current = null
      }

      const latest = (state.sessions[sid] ?? session) as Session
      const finalToolCalls = Object.values(localToolCalls).sort(
        (a, b) => a.seq - b.seq,
      )
      const finalSession: Session = {
        ...latest,
        title: titleNext,
        updatedAt: Date.now(),
        messages: [
          ...latest.messages.filter(
            (m) => m.id !== userMessage.id && m.id !== assistantId,
          ),
          userMessage,
          {
            ...assistant,
            text: accumulated,
            pending: false,
            toolCalls: finalToolCalls,
          },
        ],
      }
      void persist(finalSession)
      dispatch({
        type: 'UPDATE_INDEX_ENTRY',
        entry: {
          id: finalSession.id,
          title: finalSession.title,
          updatedAt: finalSession.updatedAt,
          agentId: finalSession.agentId,
        },
      })
    },
    [
      state.currentSessionId,
      state.isStreaming,
      state.sessions,
      settings,
      dispatch,
      newSession,
      persist,
    ],
  )

  return {
    send,
    cancel,
    newSession,
    selectSession,
    deleteSession,
    setAgentForCurrentSession,
    forkFromMessage,
  }
}
