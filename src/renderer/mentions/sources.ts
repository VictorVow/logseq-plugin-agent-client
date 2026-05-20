export interface MentionSuggestion {
  kind: 'page' | 'block' | 'special'
  label: string
  /** What goes inside `@[[…]]`, or the special keyword for special suggestions. */
  insertValue: string
  detail?: string
}

interface PageRow {
  name?: string
  'original-name'?: string
  originalName?: string
  uuid?: string
}

let pagesCache: PageRow[] | null = null
let pagesCacheAt = 0
const PAGES_TTL_MS = 30_000

const refreshPages = async (): Promise<PageRow[]> => {
  const now = Date.now()
  if (pagesCache && now - pagesCacheAt < PAGES_TTL_MS) return pagesCache
  const all = (await (
    logseq.Editor as unknown as { getAllPages?: () => Promise<PageRow[]> }
  ).getAllPages?.()) as PageRow[] | undefined
  pagesCache = all ?? []
  pagesCacheAt = now
  return pagesCache
}

export const invalidatePagesCache = () => {
  pagesCache = null
  pagesCacheAt = 0
}

const pageDisplayName = (p: PageRow): string =>
  p['original-name'] ?? p.originalName ?? p.name ?? p.uuid ?? ''

export const suggestPages = async (
  query: string,
): Promise<MentionSuggestion[]> => {
  const pages = await refreshPages()
  const q = query.toLowerCase()
  const matches = pages
    .map(pageDisplayName)
    .filter(Boolean)
    .filter((name) => (q ? name.toLowerCase().includes(q) : true))
    .slice(0, 15)
  return matches.map((name) => ({
    kind: 'page',
    label: name,
    insertValue: name,
  }))
}

interface BlockRow {
  uuid?: string
  content?: string
}

export const suggestBlocks = async (
  query: string,
): Promise<MentionSuggestion[]> => {
  if (query.length < 2) return []
  const escaped = query.replace(/"/g, '\\"')
  const q = `
    [:find (pull ?b [:block/uuid :block/content])
     :where
     [?b :block/content ?c]
     [(clojure.string/includes? ?c "${escaped}")]]
  `
  let rows: BlockRow[] = []
  try {
    const res = (await logseq.DB.q(q)) as unknown[] | undefined
    rows = (res ?? [])
      .map((r) => (Array.isArray(r) ? (r[0] as BlockRow) : (r as BlockRow)))
      .filter(Boolean)
  } catch (err) {
    console.warn('[agent-client] block suggest query failed:', err)
    return []
  }
  return rows.slice(0, 10).map((row) => ({
    kind: 'block',
    label: (row.content ?? '').slice(0, 80) || row.uuid || '(empty)',
    insertValue: row.uuid ?? '',
    detail: row.uuid,
  }))
}

const SPECIALS: MentionSuggestion[] = [
  {
    kind: 'special',
    label: '@here',
    insertValue: 'here',
    detail: 'current block content',
  },
  {
    kind: 'special',
    label: '@page',
    insertValue: 'page',
    detail: 'current page content',
  },
]

export const suggestSpecials = (query: string): MentionSuggestion[] => {
  const q = query.toLowerCase()
  return SPECIALS.filter((s) => s.insertValue.toLowerCase().includes(q))
}

export const collectSuggestions = async (
  query: string,
): Promise<MentionSuggestion[]> => {
  const [pages, blocks] = await Promise.all([
    suggestPages(query),
    suggestBlocks(query),
  ])
  return [...suggestSpecials(query), ...pages, ...blocks]
}
