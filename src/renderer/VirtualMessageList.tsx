import {
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'

interface Props<T> {
  items: T[]
  getKey: (item: T) => string
  renderItem: (item: T) => ReactNode
  estimatedItemHeight?: number
  overscan?: number
  /** Auto-scroll to bottom when this value changes (e.g. message-count tick). */
  bottomSentinel?: number | string
}

interface MeasuredHeights {
  [key: string]: number
}

const DEFAULT_ESTIMATE = 140

export function VirtualMessageList<T>({
  items,
  getKey,
  renderItem,
  estimatedItemHeight = DEFAULT_ESTIMATE,
  overscan = 4,
  bottomSentinel,
}: Props<T>) {
  const scrollerRef = useRef<HTMLDivElement>(null)
  const itemRefs = useRef<Map<string, HTMLDivElement>>(new Map())
  const [heights, setHeights] = useState<MeasuredHeights>({})
  const [scrollTop, setScrollTop] = useState(0)
  const [viewportHeight, setViewportHeight] = useState(0)
  const [stickToBottom, setStickToBottom] = useState(true)

  const heightOf = useCallback(
    (key: string) => heights[key] ?? estimatedItemHeight,
    [heights, estimatedItemHeight],
  )

  // Cumulative offsets for each item.
  const offsets: number[] = []
  let total = 0
  for (const item of items) {
    offsets.push(total)
    total += heightOf(getKey(item))
  }
  const totalHeight = total

  let startIdx = 0
  while (startIdx < items.length) {
    const item = items[startIdx]!
    const off = offsets[startIdx]!
    if (off + heightOf(getKey(item)) >= scrollTop) break
    startIdx++
  }
  startIdx = Math.max(0, startIdx - overscan)

  let endIdx = startIdx
  const limit = scrollTop + viewportHeight + overscan * estimatedItemHeight
  while (endIdx < items.length && (offsets[endIdx] ?? Infinity) < limit) {
    endIdx++
  }
  endIdx = Math.min(items.length, endIdx + overscan)

  useLayoutEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    setViewportHeight(el.clientHeight)
  }, [])

  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setViewportHeight(el.clientHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const onScroll = useCallback((ev: React.UIEvent<HTMLDivElement>) => {
    const el = ev.currentTarget
    setScrollTop(el.scrollTop)
    const distanceFromBottom =
      el.scrollHeight - el.scrollTop - el.clientHeight
    setStickToBottom(distanceFromBottom < 16)
  }, [])

  // Auto-scroll to bottom when sentinel changes and we are stuck.
  useLayoutEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    if (stickToBottom) {
      el.scrollTop = el.scrollHeight
    }
  }, [stickToBottom, bottomSentinel, totalHeight])

  // Measure heights of currently rendered items.
  useLayoutEffect(() => {
    let changed = false
    const next: MeasuredHeights = { ...heights }
    for (const [key, node] of itemRefs.current.entries()) {
      const h = node.getBoundingClientRect().height
      if (h > 0 && Math.abs((heights[key] ?? 0) - h) > 0.5) {
        next[key] = h
        changed = true
      }
    }
    if (changed) setHeights(next)
  })

  const visible = items.slice(startIdx, endIdx)
  const topPad = offsets[startIdx] ?? 0
  const lastVisible = visible[visible.length - 1]
  const bottomPad =
    totalHeight -
    (offsets[endIdx - 1] ?? 0) -
    (lastVisible ? heightOf(getKey(lastVisible)) : 0)

  const setItemRef = (key: string) => (node: HTMLDivElement | null) => {
    if (node) itemRefs.current.set(key, node)
    else itemRefs.current.delete(key)
  }

  return (
    <div ref={scrollerRef} className="agent-list" onScroll={onScroll}>
      <div style={{ height: totalHeight, position: 'relative' }}>
        <div
          style={{
            transform: `translateY(${topPad}px)`,
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            padding: '12px',
          }}
        >
          {visible.map((item) => {
            const key = getKey(item)
            return (
              <div key={key} ref={setItemRef(key)}>
                {renderItem(item)}
              </div>
            )
          })}
        </div>
        <div style={{ height: Math.max(0, bottomPad) }} aria-hidden />
      </div>
    </div>
  )
}
