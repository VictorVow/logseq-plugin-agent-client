import { scanMentions } from './parser'

interface BlockEntity {
  uuid?: string
  content?: string
  children?: BlockEntity[]
}

interface PageEntity {
  name?: string
  'original-name'?: string
  originalName?: string
  uuid?: string
}

const truncate = (text: string, max: number): string => {
  if (text.length <= max) return text
  return `${text.slice(0, max)}\n…[truncated ${text.length - max} chars]`
}

const flattenBlockTree = (
  blocks: BlockEntity[] | undefined,
  depth = 0,
): string => {
  if (!blocks?.length) return ''
  return blocks
    .map((b) => {
      const indent = '  '.repeat(depth)
      const own = b.content ? `${indent}- ${b.content}` : ''
      const kids = flattenBlockTree(b.children, depth + 1)
      return [own, kids].filter(Boolean).join('\n')
    })
    .join('\n')
}

const pageName = (p: PageEntity | null | undefined): string =>
  p ? (p['original-name'] ?? p.originalName ?? p.name ?? p.uuid ?? '') : ''

const fetchPageMarkdown = async (name: string): Promise<string> => {
  try {
    const tree = (await logseq.Editor.getPageBlocksTree(name)) as
      | BlockEntity[]
      | undefined
    return flattenBlockTree(tree).trim()
  } catch (err) {
    console.warn('[agent-client] getPageBlocksTree failed:', err)
    return ''
  }
}

const fetchBlock = async (uuid: string): Promise<BlockEntity | null> => {
  try {
    const block = (await logseq.Editor.getBlock(uuid, {
      includeChildren: true,
    })) as BlockEntity | null
    return block ?? null
  } catch (err) {
    console.warn('[agent-client] getBlock failed:', err)
    return null
  }
}

const fetchPage = async (token: string): Promise<PageEntity | null> => {
  try {
    const page = (await logseq.Editor.getPage(token)) as PageEntity | null
    return page ?? null
  } catch {
    return null
  }
}

const fetchCurrentBlockContext = async (max: number): Promise<string> => {
  const block = await logseq.Editor.getCurrentBlock()
  if (!block) return '<!-- no current block -->'
  const text = (block as BlockEntity).content ?? ''
  return `<block uuid="${block.uuid}">\n${truncate(text, max)}\n</block>`
}

const fetchCurrentPageContext = async (max: number): Promise<string> => {
  const page = await logseq.Editor.getCurrentPage()
  if (!page) return '<!-- no current page -->'
  const name = pageName(page as PageEntity)
  const md = await fetchPageMarkdown(name)
  return `<page name="${name}">\n${truncate(md, max)}\n</page>`
}

const resolveBracketToken = async (
  token: string,
  max: number,
): Promise<string> => {
  // Try as page first.
  const page = await fetchPage(token)
  if (page) {
    const name = pageName(page)
    const md = await fetchPageMarkdown(name || token)
    if (md) return `<page name="${name}">\n${truncate(md, max)}\n</page>`
  }
  // Then try as block uuid.
  const block = await fetchBlock(token)
  if (block) {
    const text = [block.content, flattenBlockTree(block.children, 1)]
      .filter(Boolean)
      .join('\n')
    return `<block uuid="${block.uuid ?? token}">\n${truncate(text, max)}\n</block>`
  }
  return `<!-- mention not found: ${token} -->`
}

/**
 * Expand all @[[…]], @here, @page mentions in `text` into XML-wrapped context blocks
 * suitable to send to a model. Returns the rewritten text; the original is preserved
 * for display in the chat history.
 */
export const resolveMentions = async (
  text: string,
  maxChars: number,
): Promise<string> => {
  const tokens = scanMentions(text)
  if (tokens.length === 0) return text

  const replacements = await Promise.all(
    tokens.map(async (tok) => {
      if (tok.kind === 'special') {
        if (tok.value === 'here')
          return { token: tok, text: await fetchCurrentBlockContext(maxChars) }
        if (tok.value === 'page')
          return { token: tok, text: await fetchCurrentPageContext(maxChars) }
        return { token: tok, text: tok.full }
      }
      return {
        token: tok,
        text: await resolveBracketToken(tok.value, maxChars),
      }
    }),
  )

  let result = text
  // Apply in reverse order so indices remain valid.
  for (const { token, text: replacement } of replacements.slice().reverse()) {
    const before = result.slice(0, token.index)
    const after = result.slice(token.index + token.full.length)
    result = `${before}\n${replacement}\n${after}`
  }
  return result.trim()
}
