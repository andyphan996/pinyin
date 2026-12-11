import type { SupabaseClient } from '@supabase/supabase-js'
import { cacheKey, emptyQueue, loadCache, queueSize, saveCache, type CacheData } from './localCache'
import type { RepoSnapshot, SyncState, Word, WordContent } from './types'

const CONTENT_COLUMNS = 'id,user_id,hanzi,pinyin,meaning_vi,lesson,correct_count,wrong_count,last_reviewed_at,created_at'
const PAGE = 1000

function uuid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  })
}

export interface ResultRecord {
  id: string
  correct: boolean
}

/**
 * Lớp lưu trữ duy nhất cho từ vựng.
 * - Mọi thao tác ghi đều áp dụng ngay vào bộ nhớ đệm (localStorage) → dùng được khi offline.
 * - Thay đổi được xếp hàng đợi và đẩy lên Supabase khi có mạng.
 * - Thống kê đúng/sai được gửi dạng "cộng thêm" (delta) để không ghi đè số liệu từ thiết bị khác.
 */
export class WordRepository {
  private data: CacheData
  private listeners = new Set<() => void>()
  private syncState: SyncState
  private lastError: string | null = null
  private syncing: Promise<void> | null = null
  private syncAgain = false
  private snapshot: RepoSnapshot
  private timer: ReturnType<typeof setTimeout> | null = null
  private readonly userId: string
  private readonly client: SupabaseClient | null

  constructor(userId: string, client: SupabaseClient | null) {
    this.userId = userId
    this.client = client
    this.data = loadCache(userId)
    this.syncState = client ? (navigator.onLine ? 'idle' : 'offline') : 'local-only'
    this.snapshot = this.buildSnapshot()
  }

  /**
   * Bắt đầu tự đồng bộ: khi mở app, khi có mạng lại, khi quay lại tab/app và định kỳ mỗi phút
   * (để thấy thay đổi từ thiết bị khác). Trả về hàm dừng.
   */
  start(): () => void {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void this.sync()
    }
    // Tab khác của cùng trình duyệt vừa ghi cache → nạp lại để không ghi đè lên nhau
    const onStorage = (e: StorageEvent) => {
      if (e.key !== cacheKey(this.userId) || !e.newValue) return
      this.data = loadCache(this.userId)
      this.emit()
    }
    window.addEventListener('storage', onStorage)
    if (!this.client) return () => window.removeEventListener('storage', onStorage)

    window.addEventListener('online', this.handleOnline)
    window.addEventListener('offline', this.handleOffline)
    document.addEventListener('visibilitychange', onVisible)
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') void this.sync()
    }, 60_000)
    void this.sync()
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('online', this.handleOnline)
      window.removeEventListener('offline', this.handleOffline)
      document.removeEventListener('visibilitychange', onVisible)
      clearInterval(interval)
      if (this.timer) clearTimeout(this.timer)
      this.timer = null
    }
  }

  // ---------- Đăng ký theo dõi (dùng với useSyncExternalStore) ----------
  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
  getSnapshot = () => this.snapshot

  private buildSnapshot(): RepoSnapshot {
    return {
      words: this.data.words,
      pendingCount: queueSize(this.data.queue),
      syncState: this.syncState,
      lastSyncedAt: this.data.lastSyncedAt,
      lastError: this.lastError,
    }
  }

  private emit() {
    this.snapshot = this.buildSnapshot()
    this.listeners.forEach((l) => l())
  }

  private persist() {
    saveCache(this.userId, this.data)
    this.emit()
    this.scheduleSync()
  }

  private handleOnline = () => {
    this.syncState = 'idle'
    this.emit()
    void this.sync()
  }
  private handleOffline = () => {
    this.syncState = 'offline'
    this.emit()
  }

  private scheduleSync(delay = 800) {
    if (!this.client) return
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.sync(), delay)
  }

  // ---------- Đọc ----------
  getWords(): Word[] {
    return this.data.words
  }

  // ---------- Ghi ----------
  addWords(items: WordContent[]): Word[] {
    const now = new Date().toISOString()
    const created: Word[] = items.map((it) => ({
      id: uuid(),
      user_id: this.userId,
      hanzi: it.hanzi,
      pinyin: it.pinyin,
      meaning_vi: it.meaning_vi,
      lesson: it.lesson || null,
      correct_count: 0,
      wrong_count: 0,
      last_reviewed_at: null,
      created_at: now,
    }))
    this.data.words = [...this.data.words, ...created]
    for (const w of created) this.queueUpsert(w)
    this.persist()
    return created
  }

  updateWord(id: string, changes: Partial<WordContent>) {
    this.updateWords([{ id, changes }])
  }

  updateWords(list: { id: string; changes: Partial<WordContent> }[]) {
    const map = new Map(list.map((l) => [l.id, l.changes]))
    this.data.words = this.data.words.map((w) => {
      const ch = map.get(w.id)
      if (!ch) return w
      const updated = { ...w, ...ch, lesson: 'lesson' in ch ? ch.lesson || null : w.lesson }
      this.queueUpsert(updated)
      return updated
    })
    this.persist()
  }

  deleteWords(ids: string[]) {
    const set = new Set(ids)
    this.data.words = this.data.words.filter((w) => !set.has(w.id))
    for (const id of ids) {
      delete this.data.queue.upserts[id]
      delete this.data.queue.stats[id]
      if (this.client && !this.data.queue.deletes.includes(id)) this.data.queue.deletes.push(id)
    }
    this.persist()
  }

  /** Ghi nhận kết quả luyện tập (cộng dồn đúng/sai, cập nhật lần ôn cuối). */
  recordResults(results: ResultRecord[]) {
    if (!results.length) return
    const now = new Date().toISOString()
    const byId = new Map<string, { c: number; w: number }>()
    for (const r of results) {
      const cur = byId.get(r.id) ?? { c: 0, w: 0 }
      if (r.correct) cur.c++
      else cur.w++
      byId.set(r.id, cur)
    }
    this.data.words = this.data.words.map((w) => {
      const d = byId.get(w.id)
      if (!d) return w
      if (this.client) {
        const prev = this.data.queue.stats[w.id] ?? { correct: 0, wrong: 0, reviewed_at: now }
        this.data.queue.stats[w.id] = { correct: prev.correct + d.c, wrong: prev.wrong + d.w, reviewed_at: now }
      }
      return { ...w, correct_count: w.correct_count + d.c, wrong_count: w.wrong_count + d.w, last_reviewed_at: now }
    })
    this.persist()
  }

  private queueUpsert(w: Word) {
    if (!this.client) return
    this.data.queue.upserts[w.id] = {
      id: w.id,
      hanzi: w.hanzi,
      pinyin: w.pinyin,
      meaning_vi: w.meaning_vi,
      lesson: w.lesson,
      created_at: w.created_at,
    }
  }

  // ---------- Đồng bộ ----------
  /** Đẩy thay đổi lên server rồi tải lại toàn bộ danh sách. */
  sync(): Promise<void> {
    if (!this.client) return Promise.resolve()
    if (this.syncing) {
      this.syncAgain = true
      return this.syncing
    }
    this.syncing = this.doSync().finally(() => {
      this.syncing = null
      if (this.syncAgain) {
        this.syncAgain = false
        void this.sync()
      }
    })
    return this.syncing
  }

  private async doSync() {
    const client = this.client!
    if (!navigator.onLine) {
      this.syncState = 'offline'
      this.emit()
      return
    }
    this.syncState = 'syncing'
    this.emit()
    try {
      await this.push(client)
      const remote = await this.pull(client)
      // Áp lại các thay đổi phát sinh trong lúc đang đồng bộ
      this.data.words = this.mergePending(remote)
      this.data.lastSyncedAt = new Date().toISOString()
      this.syncState = 'idle'
      this.lastError = null
      saveCache(this.userId, this.data)
    } catch (e) {
      this.syncState = navigator.onLine ? 'error' : 'offline'
      this.lastError = e instanceof Error ? e.message : String(e)
      console.warn('Đồng bộ thất bại', e)
    }
    this.emit()
  }

  private async push(client: SupabaseClient) {
    const q = this.data.queue
    // 1. Xoá
    if (q.deletes.length) {
      const ids = [...q.deletes]
      const { error } = await client.from('words').delete().in('id', ids)
      if (error) throw error
      q.deletes = q.deletes.filter((id) => !ids.includes(id))
      saveCache(this.userId, this.data)
    }
    // 2. Thêm / sửa nội dung (không đụng tới số liệu đúng/sai)
    const ups = Object.values(q.upserts)
    for (let i = 0; i < ups.length; i += 500) {
      const batch = ups.slice(i, i + 500)
      const { error } = await client
        .from('words')
        .upsert(batch.map((u) => ({ ...u, user_id: this.userId })), { onConflict: 'id' })
      if (error) throw error
      for (const u of batch) if (q.upserts[u.id] === u) delete q.upserts[u.id]
      saveCache(this.userId, this.data)
    }
    // 3. Thống kê dạng cộng dồn
    const statEntries = Object.entries(q.stats)
    if (statEntries.length) {
      const payload = statEntries.map(([id, s]) => ({ id, correct: s.correct, wrong: s.wrong, reviewed_at: s.reviewed_at }))
      const { error } = await client.rpc('apply_word_stats', { updates: payload })
      if (error) throw error
      for (const [id, s] of statEntries) {
        const cur = q.stats[id]
        if (!cur) continue
        // Trừ phần đã gửi; giữ phần phát sinh thêm trong lúc gửi
        const rest = { correct: cur.correct - s.correct, wrong: cur.wrong - s.wrong, reviewed_at: cur.reviewed_at }
        if (rest.correct <= 0 && rest.wrong <= 0) delete q.stats[id]
        else q.stats[id] = rest
      }
      saveCache(this.userId, this.data)
    }
  }

  private async pull(client: SupabaseClient): Promise<Word[]> {
    const all: Word[] = []
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await client
        .from('words')
        .select(CONTENT_COLUMNS)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(from, from + PAGE - 1)
      if (error) throw error
      all.push(...((data ?? []) as Word[]))
      if (!data || data.length < PAGE) break
    }
    return all
  }

  /** Kết hợp dữ liệu server với các thay đổi chưa đẩy lên. */
  private mergePending(remote: Word[]): Word[] {
    const q = this.data.queue
    const deleted = new Set(q.deletes)
    const result: Word[] = []
    const seen = new Set<string>()
    for (const w of remote) {
      if (deleted.has(w.id)) continue
      seen.add(w.id)
      let cur = w
      const up = q.upserts[w.id]
      if (up) cur = { ...cur, ...up }
      const st = q.stats[w.id]
      if (st) cur = { ...cur, correct_count: cur.correct_count + st.correct, wrong_count: cur.wrong_count + st.wrong, last_reviewed_at: st.reviewed_at }
      result.push(cur)
    }
    // Từ mới tạo offline chưa lên server
    for (const up of Object.values(q.upserts)) {
      if (seen.has(up.id)) continue
      const local = this.data.words.find((w) => w.id === up.id)
      if (local) result.push(local)
    }
    return result
  }

  /** Xoá hàng đợi (dùng khi đăng xuất / chuyển dữ liệu). */
  resetQueue() {
    this.data.queue = emptyQueue()
    this.persist()
  }
}
