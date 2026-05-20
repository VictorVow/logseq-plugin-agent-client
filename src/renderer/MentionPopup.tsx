import { useEffect, useState } from 'react'

import { collectSuggestions, type MentionSuggestion } from './mentions/sources'

interface Props {
  query: string
  onPick: (s: MentionSuggestion) => void
  onDismiss: () => void
  activeIndex: number
  onActiveIndexChange: (i: number) => void
}

export const MentionPopup = ({
  query,
  onPick,
  onDismiss,
  activeIndex,
  onActiveIndexChange,
}: Props) => {
  const [items, setItems] = useState<MentionSuggestion[]>([])

  useEffect(() => {
    let cancelled = false
    collectSuggestions(query)
      .then((res) => {
        if (!cancelled) setItems(res)
      })
      .catch((err) => {
        console.warn('[agent-client] suggestion fetch failed', err)
        if (!cancelled) setItems([])
      })
    return () => {
      cancelled = true
    }
  }, [query])

  useEffect(() => {
    if (activeIndex >= items.length)
      onActiveIndexChange(Math.max(0, items.length - 1))
  }, [items.length, activeIndex, onActiveIndexChange])

  if (items.length === 0) {
    return (
      <div className="agent-popup">
        <div className="agent-popup__empty">No matches</div>
        <button
          type="button"
          className="agent-popup__dismiss"
          onClick={onDismiss}
        >
          dismiss
        </button>
      </div>
    )
  }

  return (
    <div className="agent-popup">
      {items.map((item, i) => (
        <button
          key={`${item.kind}:${item.insertValue}:${i}`}
          type="button"
          className={`agent-popup__item ${i === activeIndex ? 'is-active' : ''}`}
          onMouseEnter={() => onActiveIndexChange(i)}
          onMouseDown={(ev) => {
            ev.preventDefault()
            onPick(item)
          }}
        >
          <span className={`agent-popup__kind agent-popup__kind--${item.kind}`}>
            {item.kind}
          </span>
          <span className="agent-popup__label">{item.label}</span>
          {item.detail && (
            <span className="agent-popup__detail">{item.detail}</span>
          )}
        </button>
      ))}
    </div>
  )
}
