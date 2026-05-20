import { marked } from 'marked'
import { useMemo } from 'react'

import { ToolCallView } from './ToolCallView'
import type { Message } from './persistence/types'
import { exportMessageToMarkdown } from './export/markdown'

marked.setOptions({ async: false, breaks: true, gfm: true })

const renderMarkdown = (text: string): string => {
  try {
    return marked.parse(text) as string
  } catch {
    return text
  }
}

interface Props {
  message: Message
  onFork?: (messageId: string) => void
  onCopyMarkdown?: (messageId: string) => void
}

export const MessageBubble = ({ message, onFork, onCopyMarkdown }: Props) => {
  const html = useMemo(() => renderMarkdown(message.text), [message.text])
  const sortedTools = useMemo(() => {
    const arr = message.toolCalls ?? []
    return [...arr].sort((a, b) => a.seq - b.seq)
  }, [message.toolCalls])

  const copyText = useMemo(
    () => exportMessageToMarkdown(message),
    [message],
  )

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(copyText)
      onCopyMarkdown?.(message.id)
    } catch (err) {
      console.warn('[agent-client] clipboard copy failed', err)
    }
  }

  return (
    <div className={`agent-bubble agent-bubble--${message.role}`}>
      {message.error ? (
        <div className="agent-bubble__error">⚠️ {message.error}</div>
      ) : (
        message.text && (
          <div
            className="agent-bubble__body"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        )
      )}
      {sortedTools.length > 0 && (
        <div className="agent-bubble__tools">
          {sortedTools.map((tc) => (
            <ToolCallView key={tc.id} toolCall={tc} />
          ))}
        </div>
      )}
      {message.toolNotice && sortedTools.length === 0 && (
        <div className="agent-bubble__notice">
          <em>(agent is using tools…)</em>
        </div>
      )}
      {message.pending && !message.text && sortedTools.length === 0 && (
        <div className="agent-bubble__notice">
          <em>thinking…</em>
        </div>
      )}
      {(onFork || onCopyMarkdown) && message.role === 'assistant' && (
        <div className="agent-bubble__actions">
          {onFork && (
            <button
              type="button"
              className="agent-bubble__action"
              onClick={() => onFork(message.id)}
              title="Fork conversation from here"
            >
              ⑂ fork
            </button>
          )}
          {onCopyMarkdown && (
            <button
              type="button"
              className="agent-bubble__action"
              onClick={copyToClipboard}
              title="Copy this message as markdown"
            >
              ⧉ copy
            </button>
          )}
        </div>
      )}
    </div>
  )
}
