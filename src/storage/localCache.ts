import type { PendingQueue, Word } from './types'

/** Bộ nhớ đệm trên máy (localStorage) cho từng người dùng. */
export interface CacheData {
  words: Word[]
  queue: PendingQueue
  lastSyncedAt: string | null
}

const PREFIX = 'hocpinyin:cache:v1:'
export const cacheKey = (userId: string) => PREFIX + userId

export const emptyQueue = (): PendingQueue => ({ upserts: {}, deletes: [], stats: {} })

export function loadCache(userId: string): CacheData {
  try {
    const raw = localStorage.getItem(PREFIX + userId)
    if (raw) {
      const data = JSON.parse(raw) as CacheData
      return { words: data.words ?? [], queue: { ...emptyQueue(), ...data.queue }, lastSyncedAt: data.lastSyncedAt ?? null }
    }
  } catch {
    /* dữ liệu hỏng → bỏ qua */
  }
  return { words: [], queue: emptyQueue(), lastSyncedAt: null }
}

export function saveCache(userId: string, data: CacheData): void {
  try {
    localStorage.setItem(PREFIX + userId, JSON.stringify(data))
  } catch (e) {
    console.warn('Không lưu được bộ nhớ đệm', e)
  }
}

export function clearCache(userId: string): void {
  localStorage.removeItem(PREFIX + userId)
}

export function queueSize(q: PendingQueue): number {
  return Object.keys(q.upserts).length + q.deletes.length + Object.keys(q.stats).length
}
