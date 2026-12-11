import { describe, expect, it } from 'vitest'
import { checkAnswer, splitPinyin, syllablesOf, tonesOf } from './tones'

const texts = (s: string) => syllablesOf(s).map((x) => `${x.text}${x.tone}`)

describe('tách âm tiết pinyin', () => {
  it('có khoảng trắng', () => {
    expect(texts('nǐ hǎo')).toEqual(['nǐ3', 'hǎo3'])
  })
  it('viết liền, có thanh nhẹ', () => {
    expect(texts('xièxie')).toEqual(['xiè4', 'xie5'])
    expect(texts('péngyou')).toEqual(['péng2', 'you5'])
    expect(texts('Zhōngguó')).toEqual(['Zhōng1', 'guó2'])
  })
  it('dùng dấu thanh để tách đúng (xī\'ān / xīān ≠ xiān)', () => {
    expect(texts("Xī'ān")).toEqual(['Xī1', 'ān1'])
    expect(texts('xīān')).toEqual(['xī1', 'ān1'])
    expect(texts('xiān')).toEqual(['xiān1'])
  })
  it('dạng số và ü', () => {
    expect(texts('lv4se4')).toEqual(['lǜ4', 'sè4'])
    expect(texts('nü3 er2')).toEqual(['nǚ3', 'ér2'])
  })
  it('âm cuốn lưỡi', () => {
    expect(texts('yìdiǎnr')).toEqual(['yì4', 'diǎnr3'])
  })
  it('giữ ký tự không phải pinyin', () => {
    const parts = splitPinyin('nǐ hǎo!')
    expect(parts.map((p) => p.text).join('')).toBe('nǐ hǎo!')
    expect(parts.at(-1)).toMatchObject({ text: '!', tone: 0 })
  })
  it('tonesOf', () => {
    expect(tonesOf('nǐ hǎo')).toEqual([3, 3])
    expect(tonesOf('xuésheng')).toEqual([2, 5])
  })
})

describe('chấm và phản hồi thanh điệu', () => {
  it('đúng', () => {
    expect(checkAnswer('ni3hao3', 'nǐ hǎo', true)).toEqual({ kind: 'correct' })
  })
  it('đúng âm sai thanh: chỉ ra âm tiết sai', () => {
    const r = checkAnswer('ni2 hao3', 'nǐ hǎo', true)
    expect(r.kind).toBe('tone')
    if (r.kind !== 'tone') return
    expect(r.wrong).toHaveLength(1)
    expect(r.wrong[0].expected.text).toBe('nǐ')
    expect(r.wrong[0].got.tone).toBe(2)
  })
  it('thiếu thanh cũng được coi là sai thanh', () => {
    expect(checkAnswer('nihao', 'nǐ hǎo', true).kind).toBe('tone')
  })
  it('không bắt buộc thanh: vẫn đúng nhưng có ghi chú', () => {
    const r = checkAnswer('ni2hao3', 'nǐ hǎo', false)
    expect(r.kind).toBe('correct')
    expect(r.toneNote?.[0].expected.text).toBe('nǐ')
  })
  it('sai chữ', () => {
    expect(checkAnswer('nihau', 'nǐ hǎo', true).kind).toBe('wrong')
  })
})
