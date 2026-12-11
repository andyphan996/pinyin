import { SYLLABLES } from '../data/syllables'
import { matchPinyin, numberToToneMarks } from './pinyin'

const SYL_SET = new Set(SYLLABLES)
const MAX_SYL = 6

/** Nguyên âm mang dấu → thanh */
const MARK_TONE: Record<string, number> = {}
'āēīōūǖ'.split('').forEach((c) => (MARK_TONE[c] = 1))
'áéíóúǘ'.split('').forEach((c) => (MARK_TONE[c] = 2))
'ǎěǐǒǔǚ'.split('').forEach((c) => (MARK_TONE[c] = 3))
'àèìòùǜ'.split('').forEach((c) => (MARK_TONE[c] = 4))

/** Bỏ dấu thanh của 1 ký tự, giữ ü (ü → v để tra bảng âm tiết). */
function baseLetter(ch: string): string {
  const lower = ch.toLowerCase()
  if ('ǖǘǚǜü'.includes(lower)) return 'v'
  return lower.normalize('NFD').replace(/[̀-ͯ]/g, '')
}

export interface Syllable {
  /** phần chữ như trong chuỗi gốc (có dấu) */
  text: string
  /** 1–4, 5 = thanh nhẹ */
  tone: number
  /** âm tiết không dấu, ü viết là v */
  base: string
}

export type PinyinPart = Syllable | { text: string; tone: 0; base: '' }

/**
 * Tách chuỗi pinyin (dạng dấu hoặc dạng số) thành các âm tiết kèm thanh điệu.
 * "nǐ hǎo" → [nǐ(3), " ", hǎo(3)]; "xièxie" → [liè(4), xie(5)]; "Xī'ān" → [Xī(1), "'", ān(1)].
 * Ký tự không phải pinyin (khoảng trắng, dấu câu) trả về với tone = 0.
 */
export function splitPinyin(input: string): PinyinPart[] {
  const s = numberToToneMarks(input).normalize('NFC')
  const parts: PinyinPart[] = []
  const re = /[a-zA-ZüÜāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜĀÁǍÀĒÉĚÈĪÍǏÌŌÓǑÒŪÚǓÙǕǗǙǛ]+/g
  let last = 0
  for (const m of s.matchAll(re)) {
    if (m.index! > last) parts.push({ text: s.slice(last, m.index), tone: 0, base: '' })
    parts.push(...segmentWord(m[0]))
    last = m.index! + m[0].length
  }
  if (last < s.length) parts.push({ text: s.slice(last), tone: 0, base: '' })
  return parts
}

/** Tách 1 cụm chữ liền (vd "xièxie") thành âm tiết: ít âm tiết nhất, mỗi âm tiết tối đa 1 dấu thanh. */
function segmentWord(word: string): PinyinPart[] {
  const chars = Array.from(word)
  const base = chars.map(baseLetter)
  const marks = chars.map((c) => MARK_TONE[c.toLowerCase()] ?? 0)
  const n = chars.length
  // best[i] = số âm tiết ít nhất để phủ chars[0..i)
  const best: number[] = Array(n + 1).fill(Infinity)
  const prev: number[] = Array(n + 1).fill(-1)
  best[0] = 0
  for (let i = 0; i < n; i++) {
    if (best[i] === Infinity) continue
    for (let len = 1; len <= MAX_SYL && i + len <= n; len++) {
      const b = base.slice(i, i + len).join('')
      let ok = SYL_SET.has(b)
      // âm cuốn lưỡi: "nǎr", "wánr"
      if (!ok && b.length > 1 && b.endsWith('r') && SYL_SET.has(b.slice(0, -1))) ok = true
      if (!ok) continue
      if (marks.slice(i, i + len).filter(Boolean).length > 1) continue
      const cost = best[i] + 1
      // Ưu tiên ít âm tiết (xian là 1 âm tiết, không phải xi+an); bằng nhau thì lấy cách tách tìm thấy trước
      if (cost < best[i + len] || (cost === best[i + len] && i < prev[i + len])) {
        best[i + len] = cost
        prev[i + len] = i
      }
    }
  }
  if (best[n] === Infinity) return [{ text: word, tone: 0, base: '' }]
  const out: Syllable[] = []
  for (let j = n; j > 0; j = prev[j]) {
    const i = prev[j]
    const tone = marks.slice(i, j).find(Boolean) || 5
    out.unshift({ text: chars.slice(i, j).join(''), tone, base: base.slice(i, j).join('') })
  }
  return out
}

/** Chỉ các âm tiết (bỏ khoảng trắng/dấu câu). */
export function syllablesOf(pinyin: string): Syllable[] {
  return splitPinyin(pinyin).filter((p): p is Syllable => p.tone > 0)
}

/** Dãy thanh điệu của 1 từ: "nǐ hǎo" → [3, 3]. */
export function tonesOf(pinyin: string): number[] {
  return syllablesOf(pinyin).map((s) => s.tone)
}

export type AnswerCheck =
  | { kind: 'correct' }
  /** đúng chữ cái nhưng sai thanh – liệt kê âm tiết sai (nếu so được từng âm tiết) */
  | { kind: 'tone'; wrong: { expected: Syllable; got: Syllable }[] }
  | { kind: 'wrong' }

/**
 * Chấm câu trả lời và cho biết lỗi thuộc loại nào.
 * Khi không bắt buộc thanh điệu mà sai thanh, kết quả vẫn là 'correct' nhưng có `toneNote`.
 */
export function checkAnswer(
  answer: string,
  expected: string,
  requireTones: boolean,
): AnswerCheck & { toneNote?: { expected: Syllable; got: Syllable }[] } {
  const strictOk = matchPinyin(answer, expected, true)
  if (strictOk) return { kind: 'correct' }
  const lettersOk = matchPinyin(answer, expected, false)
  if (!lettersOk) return { kind: 'wrong' }
  const wrong = toneDiff(answer, expected)
  if (!requireTones) return { kind: 'correct', toneNote: wrong }
  return { kind: 'tone', wrong }
}

/** So từng âm tiết để chỉ ra âm tiết nào sai thanh. */
function toneDiff(answer: string, expected: string) {
  // Với đáp án có nhiều cách đọc "a / b", lấy cách đọc khớp chữ cái
  const exp = expected.split(/[/;｜|]/).find((e) => matchPinyin(answer, e, false)) ?? expected
  const e = syllablesOf(exp)
  const a = syllablesOf(answer)
  if (e.length !== a.length) return []
  const wrong: { expected: Syllable; got: Syllable }[] = []
  e.forEach((s, i) => {
    if (s.tone !== a[i].tone) wrong.push({ expected: s, got: a[i] })
  })
  return wrong
}

export const TONE_NAMES: Record<number, string> = {
  1: 'thanh 1 (ngang)',
  2: 'thanh 2 (lên)',
  3: 'thanh 3 (xuống-lên)',
  4: 'thanh 4 (xuống)',
  5: 'thanh nhẹ',
}

/** Màu theo quy ước phổ biến (Pleco/Dong Chinese): 1 đỏ, 2 cam, 3 xanh lá, 4 xanh dương, nhẹ xám. */
export const TONE_COLOR_CLASS: Record<number, string> = {
  1: 'text-red-600',
  2: 'text-orange-500',
  3: 'text-green-600',
  4: 'text-blue-600',
  5: 'text-slate-400',
}
