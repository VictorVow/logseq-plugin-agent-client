import { del, get, keys, set } from 'idb-keyval'

import type { Session, SessionIndexEntry } from './types'

const INDEX_KEY = 'session-index'
const sessionKey = (id: string) => `session:${id}`

export const loadIndex = async (): Promise<SessionIndexEntry[]> => {
  const idx = (await get<SessionIndexEntry[]>(INDEX_KEY)) ?? []
  return idx.sort((a, b) => b.updatedAt - a.updatedAt)
}

export const loadSession = async (id: string): Promise<Session | undefined> => {
  return await get<Session>(sessionKey(id))
}

export const saveSession = async (session: Session): Promise<void> => {
  await set(sessionKey(session.id), session)
  const idx = (await get<SessionIndexEntry[]>(INDEX_KEY)) ?? []
  const without = idx.filter((entry) => entry.id !== session.id)
  without.unshift({
    id: session.id,
    title: session.title,
    updatedAt: session.updatedAt,
  })
  await set(INDEX_KEY, without)
}

export const deleteSession = async (id: string): Promise<void> => {
  await del(sessionKey(id))
  const idx = (await get<SessionIndexEntry[]>(INDEX_KEY)) ?? []
  await set(
    INDEX_KEY,
    idx.filter((entry) => entry.id !== id),
  )
}

export const allSessionKeys = async (): Promise<string[]> => {
  const ks = await keys()
  return ks.filter(
    (k): k is string => typeof k === 'string' && k.startsWith('session:'),
  )
}
