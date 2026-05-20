import { useEffect, useRef, useState } from 'react'

import { MentionPopup } from './MentionPopup'
import {
  detectMention,
  type MentionContext,
  replaceMention,
} from './mentions/parser'
import type { MentionSuggestion } from './mentions/sources'
import { useChatState } from './state/ChatContext'
import { useChat } from './state/useChat'

export const InputArea = () => {
  const { send, cancel } = useChat()
  const { state, dispatch } = useChatState()
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [text, setText] = useState('')
  const [mentionCtx, setMentionCtx] = useState<MentionContext | null>(null)
  const [activeIdx, setActiveIdx] = useState(0)

  useEffect(() => {
    if (state.pendingPrefill) {
      setText((prev) => prev + state.pendingPrefill)
      dispatch({ type: 'SET_PREFILL', text: null })
      textareaRef.current?.focus()
    }
  }, [state.pendingPrefill, dispatch])

  const updateMention = (value: string, caret: number) => {
    setMentionCtx(detectMention(value, caret))
  }

  const onChange = (ev: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = ev.target.value
    setText(value)
    updateMention(value, ev.target.selectionStart ?? value.length)
  }

  const onPickSuggestion = (s: MentionSuggestion) => {
    if (!mentionCtx) return
    const { newText, newCursor } = replaceMention(text, mentionCtx, {
      kind: s.kind,
      value: s.insertValue,
    })
    setText(newText)
    setMentionCtx(null)
    requestAnimationFrame(() => {
      const ta = textareaRef.current
      if (ta) {
        ta.focus()
        ta.setSelectionRange(newCursor, newCursor)
      }
    })
  }

  const submit = () => {
    if (!text.trim() || state.isStreaming) return
    void send(text)
    setText('')
    setMentionCtx(null)
  }

  const onKeyDown = (ev: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (mentionCtx) {
      if (ev.key === 'ArrowDown') {
        ev.preventDefault()
        setActiveIdx((i) => i + 1)
        return
      }
      if (ev.key === 'ArrowUp') {
        ev.preventDefault()
        setActiveIdx((i) => Math.max(0, i - 1))
        return
      }
      if (ev.key === 'Escape') {
        ev.preventDefault()
        setMentionCtx(null)
        return
      }
      if (ev.key === 'Enter' && !ev.shiftKey) {
        // Let the popup's own click handler pick the active item by simulating it.
        const popup = document.querySelector<HTMLButtonElement>(
          '.agent-popup__item.is-active',
        )
        if (popup) {
          ev.preventDefault()
          popup.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
          return
        }
      }
    }

    if (ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey)) {
      ev.preventDefault()
      submit()
    }
  }

  return (
    <div className="agent-input">
      {mentionCtx && (
        <MentionPopup
          query={mentionCtx.query}
          activeIndex={activeIdx}
          onActiveIndexChange={setActiveIdx}
          onPick={onPickSuggestion}
          onDismiss={() => setMentionCtx(null)}
        />
      )}
      <textarea
        ref={textareaRef}
        className="agent-input__textarea"
        placeholder="Ask the agent…  (Ctrl/Cmd+Enter to send)"
        value={text}
        onChange={onChange}
        onKeyDown={onKeyDown}
        rows={4}
      />
      <div className="agent-input__row">
        {state.isStreaming ? (
          <button
            type="button"
            className="agent-btn agent-btn--stop"
            onClick={cancel}
          >
            Stop
          </button>
        ) : (
          <button
            type="button"
            className="agent-btn agent-btn--send"
            disabled={!text.trim()}
            onClick={submit}
          >
            Send
          </button>
        )}
      </div>
    </div>
  )
}
