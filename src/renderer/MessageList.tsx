import { useEffect, useRef } from 'react'

import { MessageBubble } from './MessageBubble'
import { VirtualMessageList } from './VirtualMessageList'
import type { Message } from './persistence/types'
import { useSettings } from './state/SettingsContext'

interface Props {
  messages: Message[]
  onFork?: (messageId: string) => void
  onCopyMarkdown?: (messageId: string) => void
}

export const MessageList = ({ messages, onFork, onCopyMarkdown }: Props) => {
  const ref = useRef<HTMLDivElement>(null)
  const settings = useSettings()

  useEffect(() => {
    if (settings.virtualised) return
    const el = ref.current
    if (!el) return
    el.scrollTop = el.scrollHeight
  }, [messages, settings.virtualised])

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

  if (settings.virtualised) {
    const tick =
      messages.length +
      ':' +
      (messages[messages.length - 1]?.text.length ?? 0) +
      ':' +
      (messages[messages.length - 1]?.toolCalls?.length ?? 0)
    return (
      <VirtualMessageList
        items={messages}
        getKey={(m) => m.id}
        bottomSentinel={tick}
        renderItem={(m) => (
          <MessageBubble
            message={m}
            onFork={onFork}
            onCopyMarkdown={onCopyMarkdown}
          />
        )}
      />
    )
  }

  return (
    <div className="agent-list" ref={ref}>
      {messages.map((m) => (
        <MessageBubble
          key={m.id}
          message={m}
          onFork={onFork}
          onCopyMarkdown={onCopyMarkdown}
        />
      ))}
    </div>
  )
}
