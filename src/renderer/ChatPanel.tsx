import { useState } from 'react'

import { InputArea } from './InputArea'
import { MessageList } from './MessageList'
import { downloadSessionAsMarkdown } from './export/markdown'
import { sendClose, sendSetFloating } from './paneBridge'
import { useChatState } from './state/ChatContext'
import { useSettings } from './state/SettingsContext'
import { useChat } from './state/useChat'
import { findAgent } from '../settings'

interface Props {
  headerRef?: React.MutableRefObject<HTMLElement | null>
}

export const ChatPanel = ({ headerRef }: Props) => {
  const { state } = useChatState()
  const {
    newSession,
    selectSession,
    deleteSession,
    setAgentForCurrentSession,
    forkFromMessage,
  } = useChat()
  const settings = useSettings()
  const [historyOpen, setHistoryOpen] = useState(false)
  const [forkedNote, setForkedNote] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const session = state.currentSessionId
    ? state.sessions[state.currentSessionId]
    : null
  const activeAgent = findAgent(settings, session?.agentId)
  const providerLabel = `${activeAgent.label} · ${activeAgent.url}`

  const onExportMarkdown = () => {
    if (!session) return
    downloadSessionAsMarkdown(session)
  }

  const onFork = (messageId: string) => {
    const forked = forkFromMessage(messageId)
    if (forked) {
      setForkedNote(forked.id)
      setTimeout(() => setForkedNote(null), 2000)
    }
  }

  const onCopyMarkdown = (messageId: string) => {
    setCopiedId(messageId)
    setTimeout(() => setCopiedId(null), 1500)
  }

  return (
    <div className="agent-chat">
      <header
        className="agent-header"
        ref={(node) => {
          if (headerRef) headerRef.current = node
        }}
      >
        <button
          type="button"
          className="agent-header__title"
          onClick={() => setHistoryOpen((v) => !v)}
          title="Show session history"
        >
          {session?.title ?? 'New chat'}{' '}
          <span className="agent-header__chevron">▾</span>
        </button>
        {settings.agents.length > 1 && (
          <select
            className="agent-header__agent"
            value={session?.agentId ?? settings.defaultAgentId}
            onChange={(ev) => setAgentForCurrentSession(ev.target.value)}
            title="Switch agent backend for this session"
          >
            {settings.agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        )}
        <div className="agent-header__meta" title={providerLabel}>
          {providerLabel}
        </div>
        <div className="agent-header__actions">
          <button
            type="button"
            className="agent-btn agent-btn--ghost"
            onClick={() => newSession()}
          >
            + New
          </button>
          <button
            type="button"
            className="agent-btn agent-btn--ghost"
            onClick={onExportMarkdown}
            disabled={!session || session.messages.length === 0}
            title="Export session as markdown"
          >
            ⇩ md
          </button>
          <button
            type="button"
            className="agent-btn agent-btn--ghost"
            onClick={() => sendSetFloating(!settings.floatingMode)}
            title={
              settings.floatingMode
                ? 'Dock to right edge'
                : 'Detach into floating window'
            }
          >
            {settings.floatingMode ? '⤓' : '⤢'}
          </button>
          <button
            type="button"
            className="agent-btn agent-btn--ghost"
            onClick={() => sendClose()}
          >
            Close
          </button>
        </div>
      </header>

      {historyOpen && (
        <aside className="agent-history">
          {state.sessionIndex.length === 0 ? (
            <div className="agent-history__empty">No prior sessions.</div>
          ) : (
            state.sessionIndex.map((entry) => (
              <div
                key={entry.id}
                className={`agent-history__row ${entry.id === state.currentSessionId ? 'is-active' : ''}`}
              >
                <button
                  type="button"
                  className="agent-history__select"
                  onClick={() => {
                    void selectSession(entry.id)
                    setHistoryOpen(false)
                  }}
                >
                  <span className="agent-history__title">{entry.title}</span>
                  <span className="agent-history__date">
                    {new Date(entry.updatedAt).toLocaleString()}
                    {entry.agentId ? ` · ${entry.agentId}` : ''}
                  </span>
                </button>
                <button
                  type="button"
                  className="agent-history__delete"
                  onClick={() => void deleteSession(entry.id)}
                  title="Delete"
                >
                  ×
                </button>
              </div>
            ))
          )}
        </aside>
      )}

      {forkedNote && (
        <div className="agent-toast">Forked into a new session.</div>
      )}
      {copiedId && <div className="agent-toast">Copied to clipboard.</div>}

      <MessageList
        messages={session?.messages ?? []}
        onFork={onFork}
        onCopyMarkdown={onCopyMarkdown}
      />
      <InputArea />
    </div>
  )
}
