import { useEffect, useRef } from 'react'

import { MessageBubble } from './MessageBubble'
import type { Message } from './persistence/types'

interface Props {
  messages: Message[]
}

export const MessageList = ({ messages }: Props) => {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.scrollTop = el.scrollHeight
  }, [messages])

  if (messages.length === 0) {
    return (
      <div className="agent-empty">
        <div>Type a message to start.</div>
        <div className="agent-empty__hint">
          Use <code>@here</code>, <code>@page</code>, or <code>@[[page]]</code>{' '}
          to attach context.
        </div>
      </div>
    )
  }

  return (
    <div className="agent-list" ref={ref}>
      {messages.map((m) => (
        <MessageBubble key={m.id} message={m} />
      ))}
    </div>
  )
}
