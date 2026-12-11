import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { WordRepository } from './repository'
import type { Word } from './types'

// ---- Môi trường trình duyệt giả lập ----
const store = new Map<string, string>()
let online = true
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
})
vi.stubGlobal('navigator', { get onLine() { return online } })
vi.stubGlobal('window', { addEventListener: () => {}, removeEventListener: () => {} })

/** Supabase giả: lưu bảng words trong bộ nhớ, mô phỏng upsert/delete/select/rpc. */
function fakeClient(server: Map<string, Word>) {
  const calls: string[] = []
  const client = {
    from: () => ({
      delete: () => ({
        in: async (_c: string, ids: string[]) => {
          if (!online) throw new Error('offline')
          calls.push('delete')
          ids.forEach((id) => server.delete(id))
          return { error: null }
        },
      }),
      upsert: async (rows: Partial<Word>[]) => {
        if (!online) throw new Error('offline')
        calls.push('upsert')
        for (const r of rows) {
          const cur = server.get(r.id!)
          server.set(r.id!, { correct_count: 0, wrong_count: 0, last_reviewed_at: null, ...cur, ...r } as Word)
        }
        return { error: null }
      },
      select: () => {
        const q = {
          order: () => q,
          range: async (from: number, to: number) => ({ data: [...server.values()].slice(from, to + 1), error: null }),
        }
        return q
      },
    }),
    rpc: async (_name: string, { updates }: { updates: { id: string; correct: number; wrong: number; reviewed_at: string }[] }) => {
      calls.push('rpc')
      for (const u of updates) {
        const w = server.get(u.id)
        if (w) server.set(u.id, { ...w, correct_count: w.correct_count + u.correct, wrong_count: w.wrong_count + u.wrong, last_reviewed_at: u.reviewed_at })
      }
      return { error: null }
    },
  }
  return { client: client as unknown as SupabaseClient, calls }
}

beforeEach(() => {
  store.clear()
  online = true
})

describe('WordRepository', () => {
  it('chế độ khách: lưu trên máy, không đồng bộ', () => {
    const repo = new WordRepository('guest', null)
    repo.addWords([{ hanzi: '你好', pinyin: 'nǐ hǎo', meaning_vi: 'xin chào', lesson: 'Bài 1' }])
    expect(repo.getSnapshot().syncState).toBe('local-only')
    expect(repo.getSnapshot().pendingCount).toBe(0)
    const again = new WordRepository('guest', null)
    expect(again.getWords().map((w) => w.hanzi)).toEqual(['你好'])
  })

  it('offline: ghi vào hàng đợi, có mạng lại thì đẩy lên server', async () => {
    const server = new Map<string, Word>()
    const { client } = fakeClient(server)
    online = false
    const repo = new WordRepository('u1', client)
    const [w] = repo.addWords([{ hanzi: '谢谢', pinyin: 'xièxie', meaning_vi: 'cảm ơn', lesson: null }])
    repo.recordResults([{ id: w.id, correct: true }, { id: w.id, correct: false }])
    await repo.sync()
    expect(repo.getSnapshot().syncState).toBe('offline')
    expect(repo.getSnapshot().pendingCount).toBe(2) // 1 upsert + 1 thống kê
    expect(server.size).toBe(0)

    online = true
    await repo.sync()
    expect(repo.getSnapshot().pendingCount).toBe(0)
    expect(repo.getSnapshot().syncState).toBe('idle')
    const s = server.get(w.id)!
    expect(s.hanzi).toBe('谢谢')
    expect([s.correct_count, s.wrong_count]).toEqual([1, 1])
    expect(repo.getWords()[0].correct_count).toBe(1)
  })

  it('thống kê cộng dồn, không ghi đè số liệu từ thiết bị khác', async () => {
    const server = new Map<string, Word>()
    const { client } = fakeClient(server)
    const repo = new WordRepository('u1', client)
    const [w] = repo.addWords([{ hanzi: '好', pinyin: 'hǎo', meaning_vi: 'tốt', lesson: null }])
    await repo.sync()
    // thiết bị khác đã cộng thêm 5 lần đúng
    server.set(w.id, { ...server.get(w.id)!, correct_count: 5 })
    repo.recordResults([{ id: w.id, correct: true }])
    await repo.sync()
    expect(server.get(w.id)!.correct_count).toBe(6)
    expect(repo.getWords()[0].correct_count).toBe(6)
  })

  it('sửa nội dung không đụng tới thống kê; xoá được đẩy lên server', async () => {
    const server = new Map<string, Word>()
    const { client, calls } = fakeClient(server)
    const repo = new WordRepository('u1', client)
    const [a, b] = repo.addWords([
      { hanzi: '猫', pinyin: 'māo', meaning_vi: 'mèo', lesson: 'Bài 1' },
      { hanzi: '狗', pinyin: 'gǒu', meaning_vi: 'chó', lesson: 'Bài 1' },
    ])
    repo.recordResults([{ id: a.id, correct: false }])
    await repo.sync()
    repo.updateWord(a.id, { meaning_vi: 'con mèo', lesson: null })
    repo.deleteWords([b.id])
    await repo.sync()
    expect(calls).toContain('delete')
    expect(server.has(b.id)).toBe(false)
    const sa = server.get(a.id)!
    expect(sa.meaning_vi).toBe('con mèo')
    expect(sa.lesson).toBe(null)
    expect(sa.wrong_count).toBe(1)
  })
})
