export interface Word {
  id: string
  user_id: string
  hanzi: string
  pinyin: string
  meaning_vi: string
  lesson: string | null
  correct_count: number
  wrong_count: number
  last_reviewed_at: string | null
  created_at: string
}

/** Phần nội dung của từ mà người dùng sửa được. */
export type WordContent = Pick<Word, 'hanzi' | 'pinyin' | 'meaning_vi' | 'lesson'>

export interface StatDelta {
  correct: number
  wrong: number
  reviewed_at: string
}

/** Các thay đổi chưa đẩy lên server. */
export interface PendingQueue {
  upserts: Record<string, Pick<Word, 'id' | 'hanzi' | 'pinyin' | 'meaning_vi' | 'lesson' | 'created_at'>>
  deletes: string[]
  stats: Record<string, StatDelta>
}

export type SyncState = 'local-only' | 'idle' | 'syncing' | 'offline' | 'error'

export interface RepoSnapshot {
  words: Word[]
  pendingCount: number
  syncState: SyncState
  lastSyncedAt: string | null
  lastError: string | null
}
