import { pinyin as toPinyin, polyphonic } from 'pinyin-pro'

/** Bảng nguyên âm mang dấu theo thanh 1–4. */
const TONE_MARKS: Record<string, string[]> = {
  a: ['ā', 'á', 'ǎ', 'à'],
  e: ['ē', 'é', 'ě', 'è'],
  i: ['ī', 'í', 'ǐ', 'ì'],
  o: ['ō', 'ó', 'ǒ', 'ò'],
  u: ['ū', 'ú', 'ǔ', 'ù'],
  ü: ['ǖ', 'ǘ', 'ǚ', 'ǜ'],
}

const VOWELS = 'aeiouü'

/** Chuẩn hoá các cách viết ü: "v", "u:" → "ü". Giữ nguyên các ký tự khác. */
export function normalizeUmlaut(s: string): string {
  return s
    .normalize('NFC')
    .replace(/u:/gi, (m) => (m[0] === 'U' ? 'Ü' : 'ü'))
    .replace(/v/g, 'ü')
    .replace(/V/g, 'Ü')
}

/** Đặt dấu thanh vào một "cụm" chữ cái (thường là một âm tiết). */
function applyTone(syllable: string, tone: number): string {
  if (tone < 1 || tone > 4) return syllable // thanh nhẹ (0, 5) → không dấu
  const lower = syllable.toLowerCase()
  // Tìm cụm nguyên âm cuối cùng trong chuỗi
  let end = -1
  for (let i = lower.length - 1; i >= 0; i--) {
    if (VOWELS.includes(lower[i])) {
      end = i
      break
    }
  }
  if (end === -1) return syllable
  let start = end
  while (start > 0 && VOWELS.includes(lower[start - 1])) start--
  const cluster = lower.slice(start, end + 1)

  let idx: number
  if (cluster.includes('a')) idx = cluster.indexOf('a')
  else if (cluster.includes('e')) idx = cluster.indexOf('e')
  else if (cluster.includes('ou')) idx = cluster.indexOf('o')
  else idx = cluster.length - 1 // iu → u, ui → i, ...

  const pos = start + idx
  const ch = lower[pos]
  let marked = TONE_MARKS[ch][tone - 1]
  if (syllable[pos] !== ch) marked = marked.toUpperCase()
  return syllable.slice(0, pos) + marked + syllable.slice(pos + 1)
}

/**
 * Chuyển pinyin dạng số thanh sang dạng có dấu.
 * "ni3 hao3" → "nǐ hǎo", "lv4" → "lǜ", "ma5" → "ma". Chuỗi đã có dấu giữ nguyên.
 */
export function numberToToneMarks(input: string): string {
  const s = normalizeUmlaut(input)
  return s.replace(/([a-zA-ZüÜ]+)([0-5])/g, (_m, letters: string, tone: string) =>
    applyTone(letters, Number(tone)),
  )
}

/** Chuỗi có chứa số thanh điệu (vd "ni3") không? */
export function hasToneNumbers(s: string): boolean {
  return /[a-zA-ZüÜv:][0-5]/.test(s)
}

/** Bỏ dấu thanh (giữ ü). */
export function stripTones(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u0307\u0309-\u036f]/g, '') // giữ \u0308 (dấu hai chấm của ü)
    .normalize('NFC')
}

/** Đưa pinyin về dạng chuẩn để so sánh. */
export function canonicalPinyin(input: string, requireTones: boolean): string {
  let s = numberToToneMarks(input.trim()).toLowerCase()
  // Bỏ mọi ký tự không phải chữ cái (khoảng trắng, dấu nháy, gạch nối, dấu câu, số còn sót)
  s = s.normalize('NFD').replace(/[^\p{L}\p{M}]/gu, '').normalize('NFC')
  if (!requireTones) s = stripTones(s)
  return s
}

/**
 * So khớp câu trả lời pinyin với đáp án.
 * Đáp án có thể chứa nhiều cách đọc ngăn cách bởi "/" hoặc ";".
 */
export function matchPinyin(answer: string, expected: string, requireTones = true): boolean {
  const a = canonicalPinyin(answer, requireTones)
  if (!a) return false
  return expected
    .split(/[\/;｜|]/)
    .map((e) => canonicalPinyin(e, requireTones))
    .some((e) => e.length > 0 && e === a)
}

const HAN_RE = /\p{Script=Han}/u

export function containsHan(s: string): boolean {
  return HAN_RE.test(s)
}

/** Sinh pinyin có dấu cho chuỗi chữ Hán. */
export function generatePinyin(hanzi: string): string {
  if (!containsHan(hanzi)) return ''
  return toPinyin(hanzi.trim(), { toneType: 'symbol', nonZh: 'consecutive' })
    .replace(/\s+/g, ' ')
    .trim()
}

export interface PolyphonicChar {
  char: string
  index: number
  readings: string[]
}

/** Liệt kê các chữ đa âm trong chuỗi (có hơn 1 cách đọc). */
export function findPolyphonic(hanzi: string): PolyphonicChar[] {
  const chars = Array.from(hanzi)
  const res: PolyphonicChar[] = []
  chars.forEach((char, index) => {
    if (!HAN_RE.test(char)) return
    const readings = polyphonic(char, { toneType: 'symbol', type: 'array' })[0] ?? []
    if (readings.length > 1) res.push({ char, index, readings })
  })
  return res
}

/** Chuẩn hoá pinyin người dùng nhập/trong file để lưu (dạng có dấu, gọn khoảng trắng). */
export function normalizeStoredPinyin(s: string): string {
  return numberToToneMarks(s).replace(/\s+/g, ' ').trim()
}
