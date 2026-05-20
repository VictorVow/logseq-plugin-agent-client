import { useState } from 'react'

import { InputArea } from './InputArea'
import { MessageList } from './MessageList'
import { sendClose } from './paneBridge'
import { useChatState } from './state/ChatContext'
import { useSettings } from './state/SettingsContext'
import { useChat } from './state/useChat'

export const ChatPanel = () => {
  const { state } = useChatState()
  const { newSession, selectSession, deleteSession } = useChat()
  const settings = useSettings()
  const [historyOpen, setHistoryOpen] = useState(false)

  const session = state.currentSessionId
    ? state.sessions[state.currentSessionId]
    : null
  const providerLabel = `ACP · ${settings.acpSidecarUrl}`

  return (
    <div className="agent-chat">
      <header className="agent-header">
        <button
          type="button"
          className="agent-header__title"
          onClick={() => setHistoryOpen((v) => !v)}
          title="Show session history"
        >
          {session?.title ?? 'New chat'}{' '}
          <span className="agent-header__chevron">▾</span>
        </button>
        <div className="agent-header__meta">{providerLabel}</div>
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

      <MessageList messages={session?.messages ?? []} />
      <InputArea />
    </div>
  )
}
