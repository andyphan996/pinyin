import { describe, expect, it } from 'vitest'
import { canonicalPinyin, findPolyphonic, generatePinyin, matchPinyin, numberToToneMarks, stripTones } from './pinyin'

describe('numberToToneMarks', () => {
  it('chuyển số thanh sang dấu', () => {
    expect(numberToToneMarks('ni3 hao3')).toBe('nǐ hǎo')
    expect(numberToToneMarks('ni3hao3')).toBe('nǐhǎo')
    expect(numberToToneMarks('xie4xie5')).toBe('xièxie')
    expect(numberToToneMarks('ma0')).toBe('ma')
  })
  it('đặt dấu đúng quy tắc a/e, ou, iu, ui', () => {
    expect(numberToToneMarks('hao3')).toBe('hǎo')
    expect(numberToToneMarks('xue2')).toBe('xué')
    expect(numberToToneMarks('dou1')).toBe('dōu')
    expect(numberToToneMarks('liu4')).toBe('liù')
    expect(numberToToneMarks('gui4')).toBe('guì')
    expect(numberToToneMarks('er2')).toBe('ér')
  })
  it('hiểu v và u: là ü', () => {
    expect(numberToToneMarks('lv4')).toBe('lǜ')
    expect(numberToToneMarks('nu:3')).toBe('nǚ')
    expect(numberToToneMarks('lve4')).toBe('lüè')
  })
  it('giữ chữ hoa', () => {
    expect(numberToToneMarks('Ni3')).toBe('Nǐ')
    expect(numberToToneMarks('An1')).toBe('Ān')
  })
  it('để nguyên chuỗi đã có dấu', () => {
    expect(numberToToneMarks('nǐ hǎo')).toBe('nǐ hǎo')
  })
})

describe('matchPinyin – bắt buộc thanh điệu', () => {
  const ok = (a: string, e: string) => expect(matchPinyin(a, e, true), `${a} ~ ${e}`).toBe(true)
  const no = (a: string, e: string) => expect(matchPinyin(a, e, true), `${a} !~ ${e}`).toBe(false)

  it('chấp nhận dạng số và dạng dấu, có/không khoảng trắng', () => {
    ok('ni3hao3', 'nǐ hǎo')
    ok('ni3 hao3', 'nǐ hǎo')
    ok('nǐhǎo', 'nǐ hǎo')
    ok('nǐ hǎo', 'nǐ hǎo')
    ok('  ni3   hao3 ', 'nǐ hǎo')
  })
  it('không phân biệt hoa thường, bỏ qua dấu nháy', () => {
    ok('NI3 HAO3', 'nǐ hǎo')
    ok('Nǐ Hǎo', 'nǐ hǎo')
    ok("xi1'an1", 'xī ān')
    ok('xi1an1', "Xī'ān")
    ok('tian1 an1 men2', "Tiān'ānmén")
  })
  it('v và u: là ü', () => {
    ok('lv4', 'lǜ')
    ok('lu:4', 'lǜ')
    ok('nv3 er2', 'nǚ ér')
    ok('lüe4', 'lüè')
    no('lu4', 'lǜ')
  })
  it('thanh nhẹ ghi 5, 0 hoặc không ghi', () => {
    ok('xie4xie5', 'xièxie')
    ok('xie4xie0', 'xièxie')
    ok('xie4xie', 'xièxie')
    ok('peng2you', 'péng you')
    no('xie4xie4', 'xièxie')
  })
  it('sai thanh hoặc sai chữ thì không khớp', () => {
    no('ni2 hao3', 'nǐ hǎo')
    no('nihao', 'nǐ hǎo')
    no('ni3 hao', 'nǐ hǎo')
    no('ni3 hau3', 'nǐ hǎo')
    no('', 'nǐ hǎo')
  })
  it('đáp án có thể nhập dạng số', () => {
    ok('nǐ hǎo', 'ni3 hao3')
  })
  it('đáp án có nhiều cách đọc ngăn bởi /', () => {
    ok('yi1', 'yī / yí')
    ok('yi2', 'yī / yí')
    no('yi3', 'yī / yí')
  })
})

describe('matchPinyin – không bắt buộc thanh điệu', () => {
  it('chỉ so phần chữ cái', () => {
    expect(matchPinyin('nihao', 'nǐ hǎo', false)).toBe(true)
    expect(matchPinyin('ni2 hao4', 'nǐ hǎo', false)).toBe(true)
    expect(matchPinyin('NI HAO', 'nǐ hǎo', false)).toBe(true)
    expect(matchPinyin('lv', 'lǜ', false)).toBe(true)
    expect(matchPinyin('nihau', 'nǐ hǎo', false)).toBe(false)
  })
})

describe('tiện ích', () => {
  it('canonicalPinyin', () => {
    expect(canonicalPinyin("Xī'ān", true)).toBe('xīān')
    expect(canonicalPinyin('lü4', false)).toBe('lü')
  })
  it('stripTones giữ ü', () => {
    expect(stripTones('lǜ nǚ hǎo')).toBe('lü nü hao')
  })
  it('generatePinyin', () => {
    expect(generatePinyin('你好')).toBe('nǐ hǎo')
    expect(generatePinyin('abc')).toBe('')
  })
  it('findPolyphonic', () => {
    const res = findPolyphonic('银行')
    expect(res).toHaveLength(1)
    expect(res[0].char).toBe('行')
    expect(res[0].readings).toContain('háng')
    expect(findPolyphonic('你')).toHaveLength(0)
  })
})
