import { marked } from 'marked'
import { useMemo } from 'react'

import type { Message } from './persistence/types'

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
}

export const MessageBubble = ({ message }: Props) => {
  const html = useMemo(() => renderMarkdown(message.text), [message.text])

  return (
    <div className={`agent-bubble agent-bubble--${message.role}`}>
      {message.error ? (
        <div className="agent-bubble__error">⚠️ {message.error}</div>
      ) : (
        <div
          className="agent-bubble__body"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      )}
      {message.toolNotice && (
        <div className="agent-bubble__notice">
          <em>(agent is using tools…)</em>
        </div>
      )}
      {message.pending && !message.text && (
        <div className="agent-bubble__notice">
          <em>thinking…</em>
        </div>
      )}
    </div>
  )
}
