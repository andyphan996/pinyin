/**
 * Test tích hợp: chạy WordRepository với supabase-js thật trên Postgres + PostgREST
 * đã chạy file supabase/migrations/001_init.sql.
 *
 * Mặc định bị bỏ qua. Để chạy cần:
 *   SUPABASE_TEST_URL=http://localhost:54321  (có đường dẫn /rest/v1 giống Supabase)
 *   SUPABASE_TEST_JWT_SECRET=<jwt secret của PostgREST>
 *   và 2 user có id bên dưới trong bảng auth.users.
 */
import { createHmac } from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { WordRepository } from './repository'

const URL_ = process.env.SUPABASE_TEST_URL
const SECRET = process.env.SUPABASE_TEST_JWT_SECRET
const USER_A = '11111111-1111-1111-1111-111111111111'
const USER_B = '22222222-2222-2222-2222-222222222222'

// ---- Môi trường trình duyệt giả lập; mỗi "thiết bị" có localStorage riêng ----
const devices: Record<string, Map<string, string>> = {}
let current = new Map<string, string>()
let online = true
vi.stubGlobal('localStorage', {
  getItem: (k: string) => current.get(k) ?? null,
  setItem: (k: string, v: string) => void current.set(k, v),
  removeItem: (k: string) => void current.delete(k),
})
vi.stubGlobal('navigator', { get onLine() { return online } })
vi.stubGlobal('window', { addEventListener: () => {}, removeEventListener: () => {} })

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
function jwt(sub: string) {
  const head = b64({ alg: 'HS256', typ: 'JWT' })
  const body = b64({ sub, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })
  const sig = createHmac('sha256', SECRET!).update(`${head}.${body}`).digest('base64url')
  return `${head}.${body}.${sig}`
}
const clientFor = (sub: string): SupabaseClient =>
  createClient(URL_!, 'anon-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${jwt(sub)}` } },
  })

/** Tạo 1 thiết bị: repository có localStorage riêng. */
function device(name: string, userId: string) {
  devices[name] ??= new Map()
  current = devices[name]
  const repo = new WordRepository(userId, clientFor(userId))
  /** Chạy thao tác trên thiết bị này (đổi sang localStorage của nó). */
  const on = async <T>(fn: (r: WordRepository) => T | Promise<T>) => {
    current = devices[name]
    return fn(repo)
  }
  return { repo, on }
}

describe.skipIf(!URL_ || !SECRET)('Đồng bộ với Supabase (tích hợp)', () => {
  let admin: SupabaseClient
  beforeAll(async () => {
    admin = clientFor(USER_A)
    // Dọn dữ liệu cũ của 2 user
    await admin.from('words').delete().neq('id', '00000000-0000-0000-0000-000000000000')
    await clientFor(USER_B).from('words').delete().neq('id', '00000000-0000-0000-0000-000000000000')
  })

  it('2 thiết bị cùng tài khoản: thêm, sửa, xoá, thống kê offline đều khớp', async () => {
    const phone = device('phone', USER_A)
    const laptop = device('laptop', USER_A)

    // Điện thoại thêm 3 từ
    const [ni, xie, mao] = await phone.on((r) =>
      r.addWords([
        { hanzi: '你好', pinyin: 'nǐ hǎo', meaning_vi: 'xin chào', lesson: 'Bài 1' },
        { hanzi: '谢谢', pinyin: 'xièxie', meaning_vi: 'cảm ơn', lesson: 'Bài 1' },
        { hanzi: '猫', pinyin: 'māo', meaning_vi: 'mèo', lesson: null },
      ]),
    )
    await phone.on((r) => r.sync())
    expect(phone.repo.getSnapshot().syncState).toBe('idle')
    expect(phone.repo.getSnapshot().pendingCount).toBe(0)

    // Laptop thấy đủ 3 từ
    await laptop.on((r) => r.sync())
    expect(laptop.repo.getWords().map((w) => w.hanzi).sort()).toEqual(['你好', '猫', '谢谢'].sort())

    // Điện thoại mất mạng, luyện tập: 你好 đúng 2 lần, 谢谢 sai 1 lần
    online = false
    await phone.on(async (r) => {
      r.recordResults([{ id: ni.id, correct: true }, { id: xie.id, correct: false }])
      r.recordResults([{ id: ni.id, correct: true }])
      await r.sync()
    })
    expect(phone.repo.getSnapshot().syncState).toBe('offline')
    expect(phone.repo.getSnapshot().pendingCount).toBe(2)
    online = true

    // Cùng lúc laptop (online) luyện 你好 đúng 1 lần, sửa nghĩa 猫, xoá 谢谢? Không – xoá 猫
    await laptop.on(async (r) => {
      r.recordResults([{ id: ni.id, correct: true }])
      r.updateWord(xie.id, { meaning_vi: 'cảm ơn bạn' })
      r.deleteWords([mao.id])
      await r.sync()
    })

    // Điện thoại có mạng lại → đồng bộ
    await phone.on((r) => r.sync())
    await laptop.on((r) => r.sync())

    for (const d of [phone, laptop]) {
      const words = d.repo.getWords()
      expect(words.map((w) => w.hanzi).sort()).toEqual(['你好', '谢谢'].sort())
      const n = words.find((w) => w.id === ni.id)!
      const x = words.find((w) => w.id === xie.id)!
      expect([n.correct_count, n.wrong_count]).toEqual([3, 0]) // 2 (offline) + 1 (laptop), không mất lượt nào
      expect([x.correct_count, x.wrong_count]).toEqual([0, 1])
      expect(x.meaning_vi).toBe('cảm ơn bạn')
      expect(n.last_reviewed_at).not.toBeNull()
      expect(d.repo.getSnapshot().pendingCount).toBe(0)
    }

    // Dữ liệu thật trên server
    const { data } = await admin.from('words').select('*').eq('id', ni.id).single()
    expect(data.correct_count).toBe(3)
    expect(data.user_id).toBe(USER_A)
  })

  it('thêm từ khi offline rồi đồng bộ sau; sửa nội dung không làm mất thống kê', async () => {
    const tablet = device('tablet', USER_A)
    online = false
    const [w] = await tablet.on((r) => r.addWords([{ hanzi: '朋友', pinyin: 'péng you', meaning_vi: 'bạn bè', lesson: 'Bài 2' }]))
    await tablet.on((r) => {
      r.recordResults([{ id: w.id, correct: false }])
      r.updateWord(w.id, { lesson: null })
    })
    online = true
    await tablet.on((r) => r.sync())
    const { data } = await admin.from('words').select('*').eq('id', w.id).single()
    expect(data.hanzi).toBe('朋友')
    expect(data.lesson).toBeNull()
    expect(data.wrong_count).toBe(1)

    await tablet.on(async (r) => {
      r.updateWord(w.id, { meaning_vi: 'người bạn', lesson: 'Bài 3' })
      await r.sync()
    })
    const { data: d2 } = await admin.from('words').select('*').eq('id', w.id).single()
    expect([d2.meaning_vi, d2.lesson, d2.wrong_count]).toEqual(['người bạn', 'Bài 3', 1])
  })

  it('RLS: tài khoản khác không đọc/sửa/xoá được từ của mình', async () => {
    const other = clientFor(USER_B)
    const { data: mine } = await admin.from('words').select('id')
    expect(mine!.length).toBeGreaterThan(0)
    const target = mine![0].id

    const { data: seen } = await other.from('words').select('*')
    expect(seen).toEqual([])

    await other.from('words').update({ meaning_vi: 'hack' }).eq('id', target)
    await other.from('words').delete().eq('id', target)
    await other.rpc('apply_word_stats', { updates: [{ id: target, correct: 100, wrong: 0, reviewed_at: new Date().toISOString() }] })
    const { error: upErr } = await other.from('words').upsert({ id: target, user_id: USER_B, hanzi: '黑', pinyin: 'hēi', meaning_vi: 'hack' })
    expect(upErr).not.toBeNull()
    const { error: insErr } = await other.from('words').insert({ user_id: USER_A, hanzi: '黑', pinyin: 'hēi', meaning_vi: 'giả mạo' })
    expect(insErr).not.toBeNull()

    const { data: after } = await admin.from('words').select('*').eq('id', target).single()
    expect(after.meaning_vi).not.toBe('hack')
    expect(after.correct_count).toBeLessThan(100)

    // Thiết bị của user B đồng bộ: chỉ thấy dữ liệu của B
    const bDev = device('b-phone', USER_B)
    await bDev.on((r) => r.sync())
    expect(bDev.repo.getWords()).toEqual([])
  })

  it('tải đủ khi có hơn 1000 từ (phân trang)', async () => {
    const big = device('big', USER_B)
    await big.on(async (r) => {
      r.addWords(Array.from({ length: 1205 }, (_, i) => ({ hanzi: `字${i}`, pinyin: 'zì', meaning_vi: `chữ ${i}`, lesson: 'Lớn' })))
      await r.sync()
    })
    expect(big.repo.getSnapshot().pendingCount).toBe(0)
    const fresh = device('big-2', USER_B)
    await fresh.on((r) => r.sync())
    expect(fresh.repo.getWords()).toHaveLength(1205)
  }, 30_000)
})
