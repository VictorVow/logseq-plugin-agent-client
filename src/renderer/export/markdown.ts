import type { Message, Session } from '../persistence/types'
import type { ToolCall } from '../providers/types'

const fence = (text: string, lang = ''): string => {
  const trimmed = text.replace(/\s+$/, '')
  return `\`\`\`${lang}\n${trimmed}\n\`\`\``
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

const toolCallToMarkdown = (tc: ToolCall): string => {
  const parts: string[] = []
  const heading =
    tc.kind && tc.kind !== tc.name ? `${tc.name} (${tc.kind})` : tc.name
  parts.push(`**Tool: ${heading}** — _${tc.status}_`)
  const input = formatJson(tc.rawInput)
  if (input) parts.push(`Input:\n${fence(input, 'json')}`)
  const content = tc.content
    .filter((c) => c.text)
    .map((c) => c.text)
    .join('\n')
  if (content) parts.push(`Output:\n${fence(content)}`)
  if (tc.terminal) parts.push(`Terminal:\n${fence(tc.terminal, 'shell')}`)
  const output = formatJson(tc.rawOutput)
  if (output) parts.push(`Raw output:\n${fence(output, 'json')}`)
  return parts.join('\n\n')
}

export const exportMessageToMarkdown = (message: Message): string => {
  const roleHeading = message.role === 'user' ? '**User**' : '**Assistant**'
  const blocks: string[] = [roleHeading]
  const body = message.raw ?? message.text
  if (body) blocks.push(body)
  if (message.error) blocks.push(`> ⚠️ ${message.error}`)
  if (message.toolCalls && message.toolCalls.length > 0) {
    const sorted = [...message.toolCalls].sort((a, b) => a.seq - b.seq)
    for (const tc of sorted) blocks.push(toolCallToMarkdown(tc))
  }
  return blocks.join('\n\n')
}

export const exportSessionToMarkdown = (session: Session): string => {
  const created = new Date(session.createdAt).toISOString()
  const updated = new Date(session.updatedAt).toISOString()
  const header = [
    `# ${session.title}`,
    `*Created: ${created}*`,
    `*Updated: ${updated}*`,
    session.agentId ? `*Agent: ${session.agentId}*` : '',
  ]
    .filter(Boolean)
    .join('\n')
  const body = session.messages
    .map((m) => exportMessageToMarkdown(m))
    .join('\n\n---\n\n')
  return `${header}\n\n${body}\n`
}

const slugify = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64) || 'session'

export const downloadSessionAsMarkdown = (session: Session): void => {
  const md = exportSessionToMarkdown(session)
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  const stamp = new Date(session.updatedAt).toISOString().replace(/[:.]/g, '-')
  a.download = `${slugify(session.title)}-${stamp}.md`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
