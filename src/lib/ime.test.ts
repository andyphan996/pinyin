import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseDict, remainingTail, splitLatinTail, suggest } from './ime'

const dict = parseDict(readFileSync(new URL('../data/ime-dict.txt', import.meta.url), 'utf8'))
const words = (raw: string) => suggest(dict, raw).candidates.map((c) => c.word)

describe('bộ gõ pinyin → chữ Hán', () => {
  it('gõ không dấu ra từ thông dụng', () => {
    expect(words('nihao')[0]).toBe('你好')
    expect(words('zhongguo')[0]).toBe('中国')
    expect(words('xuesheng')).toContain('学生')
    expect(words('laoshi')).toContain('老师')
  })
  it('lọc theo số thanh điệu', () => {
    expect(words('ma3')).toContain('马')
    expect(words('ma3')).not.toContain('妈')
    expect(words('ma1')).toContain('妈')
    expect(words('ni3hao3')[0]).toBe('你好')
    expect(words('shi4')).toContain('是')
    expect(words('shi4')).not.toContain('十')
  })
  it('hiểu v, u:, ü', () => {
    expect(words('lvse')).toContain('绿色')
    expect(words('lu:se')).toContain('绿色')
    expect(words('lüse')).toContain('绿色')
    expect(words('nv3')).toContain('女')
  })
  it('chữ đa âm tìm được theo mọi cách đọc', () => {
    expect(words('le')).toContain('了')
    expect(words('liao3')).toContain('了')
    expect(words('hang')).toContain('行')
    expect(words('xing2')).toContain('行')
  })
  it('chấp nhận khoảng trắng, dấu nháy, chữ hoa', () => {
    expect(words('Ni Hao')[0]).toBe('你好')
    expect(words("xi'an")).toContain('西安')
  })
  it('chuyển từng phần khi cả chuỗi không có trong từ điển', () => {
    const s = suggest(dict, 'woxiangqubeijingxuexi')
    expect(s.candidates.length).toBeGreaterThan(0)
    const first = s.candidates[0]
    expect(first.consumed).toBeLessThan('woxiangqubeijingxuexi'.length)
    expect(remainingTail('woxiangqubeijingxuexi', first.consumed).length).toBeGreaterThan(0)
  })
  it('vừa gợi ý cả từ vừa gợi ý chữ cho âm tiết đầu', () => {
    const s = suggest(dict, 'nihao')
    expect(s.candidates[0].word).toBe('你好')
    expect(s.candidates[0].consumed).toBe(5)
    const ni = s.candidates.find((c) => c.word === '你')!
    expect(ni.consumed).toBe(2)
    expect(remainingTail('nihao', ni.consumed)).toBe('hao')
  })
  it('không gợi ý khi không có chữ cái', () => {
    expect(words('123')).toEqual([])
    expect(words('')).toEqual([])
  })
})

describe('tách phần Latin cuối ô nhập', () => {
  it('splitLatinTail', () => {
    expect(splitLatinTail('你ha')).toEqual({ head: '你', tail: 'ha' })
    expect(splitLatinTail('nihao')).toEqual({ head: '', tail: 'nihao' })
    expect(splitLatinTail('你好')).toEqual({ head: '你好', tail: '' })
    expect(splitLatinTail('ni3 hao3')).toEqual({ head: '', tail: 'ni3 hao3' })
  })
  it('remainingTail', () => {
    expect(remainingTail('wo ai ni', 2)).toBe('ai ni')
    expect(remainingTail('lu:se', 2)).toBe('se')
    expect(remainingTail('nihao', 5)).toBe('')
  })
})
