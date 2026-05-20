import { useState } from 'react'

import type { ToolCall, ToolCallStatus } from './providers/types'

const STATUS_LABEL: Record<ToolCallStatus, string> = {
  pending: 'pending',
  in_progress: 'running',
  completed: 'done',
  failed: 'failed',
}

const STATUS_ICON: Record<ToolCallStatus, string> = {
  pending: '◌',
  in_progress: '◐',
  completed: '✓',
  failed: '✗',
}

interface Props {
  toolCall: ToolCall
}

const formatJson = (value: unknown): string => {
  if (value === undefined || value === null) return ''
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

export const ToolCallView = ({ toolCall }: Props) => {
  const isThinking =
    toolCall.kind === 'think' ||
    toolCall.id === 'thought' ||
    toolCall.id === 'plan'
  const [open, setOpen] = useState(isThinking)

  const status = toolCall.status
  const statusIcon = STATUS_ICON[status] ?? '◌'
  const statusLabel = STATUS_LABEL[status] ?? status

  const inputText = formatJson(toolCall.rawInput)
  const outputText = formatJson(toolCall.rawOutput)
  const contentText = toolCall.content
    .filter((c) => c.text)
    .map((c) => c.text)
    .join('\n')
  const terminal = toolCall.terminal ?? ''
  const isTerminal = toolCall.kind === 'execute' || Boolean(terminal)

  return (
    <div
      className={`agent-tool agent-tool--${status} ${isThinking ? 'is-thinking' : ''}`}
    >
      <button
        type="button"
        className="agent-tool__header"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className={`agent-tool__icon agent-tool__icon--${status}`}>
          {statusIcon}
        </span>
        <span className="agent-tool__name">{toolCall.name}</span>
        {toolCall.kind && (
          <span className="agent-tool__kind">{toolCall.kind}</span>
        )}
        <span className="agent-tool__status">{statusLabel}</span>
        <span className="agent-tool__chevron">{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <div className="agent-tool__body">
          {inputText && (
            <div className="agent-tool__section">
              <div className="agent-tool__label">input</div>
              <pre className="agent-tool__pre">{inputText}</pre>
            </div>
          )}
          {contentText && (
            <div className="agent-tool__section">
              <div className="agent-tool__label">
                {isThinking ? 'thought' : 'content'}
              </div>
              <pre className="agent-tool__pre">{contentText}</pre>
            </div>
          )}
          {isTerminal && terminal && (
            <div className="agent-tool__section">
              <div className="agent-tool__label">terminal</div>
              <pre className="agent-tool__pre agent-tool__pre--terminal">
                {terminal}
              </pre>
            </div>
          )}
          {outputText && (
            <div className="agent-tool__section">
              <div className="agent-tool__label">output</div>
              <pre className="agent-tool__pre">{outputText}</pre>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
