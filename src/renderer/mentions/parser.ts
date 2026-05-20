export interface MentionContext {
  /** Index of the `@` symbol. */
  start: number
  /** End index (exclusive) of the current mention region. */
  end: number
  /** Query text between `@` (or `@[[`) and the cursor / closing brackets. */
  query: string
}

/**
 * Detect an in-progress or completed @-mention containing the cursor.
 * Ported from obsidian-agent-client/src/utils/mention-parser.ts.
 */
export const detectMention = (
  text: string,
  cursor: number,
): MentionContext | null => {
  if (cursor < 0 || cursor > text.length) return null
  const upTo = text.slice(0, cursor)
  const atIndex = upTo.lastIndexOf('@')
  if (atIndex === -1) return null
  const afterAt = upTo.slice(atIndex + 1)

  if (afterAt.startsWith('[[')) {
    const closing = afterAt.indexOf(']]')
    if (closing === -1) {
      return { start: atIndex, end: cursor, query: afterAt.slice(2) }
    }
    const closingPos = atIndex + 1 + closing + 1 // index of the second ']'
    if (cursor > closingPos) return null
    return {
      start: atIndex,
      end: closingPos + 1,
      query: afterAt.slice(2, closing),
    }
  }

  if (/\s/.test(afterAt)) return null
  return { start: atIndex, end: cursor, query: afterAt }
}

export interface MentionInsert {
  kind: 'page' | 'block' | 'special'
  value: string
}

export const buildReplacementText = (insert: MentionInsert): string => {
  if (insert.kind === 'special') return ` @${insert.value} `
  return ` @[[${insert.value}]] `
}

export const replaceMention = (
  text: string,
  ctx: MentionContext,
  insert: MentionInsert,
): { newText: string; newCursor: number } => {
  const before = text.slice(0, ctx.start)
  const after = text.slice(ctx.end)
  const replacement = buildReplacementText(insert)
  return {
    newText: before + replacement + after,
    newCursor: ctx.start + replacement.length,
  }
}

const TOKEN_RE = /@(?:\[\[([^\]]+)\]\]|(here|page))/g

export interface MentionToken {
  kind: 'bracket' | 'special'
  full: string
  value: string
  index: number
}

export const scanMentions = (text: string): MentionToken[] => {
  const out: MentionToken[] = []
  for (const m of text.matchAll(TOKEN_RE)) {
    if (m[1] !== undefined) {
      out.push({
        kind: 'bracket',
        full: m[0],
        value: m[1],
        index: m.index ?? 0,
      })
    } else if (m[2] !== undefined) {
      out.push({
        kind: 'special',
        full: m[0],
        value: m[2],
        index: m.index ?? 0,
      })
    }
  }
  return out
}
