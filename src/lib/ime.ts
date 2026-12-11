/**
 * Bộ gõ pinyin → chữ Hán đơn giản, dùng khi máy không có bộ gõ tiếng Trung.
 * Từ điển (src/data/ime-dict.txt) được tải riêng khi cần, xếp theo tần suất sử dụng.
 */
import { normalizeUmlaut } from './pinyin'

export interface ImeEntry {
  word: string
  /** pinyin dạng số, cách nhau bởi khoảng trắng: "ni3 hao3" */
  pinyin: string
  /** chỉ chữ cái, ü viết là v: "nihao" */
  key: string
  /** pinyin dạng số liền: "ni3hao3" (dùng để lọc theo thanh điệu) */
  compact: string
  rank: number
}

export interface ImeDict {
  entries: ImeEntry[]
  /** chỉ số entries sắp theo key (để tìm theo tiền tố) */
  sorted: number[]
}

export function parseDict(text: string): ImeDict {
  const entries: ImeEntry[] = []
  for (const line of text.split('\n')) {
    const tab = line.indexOf('\t')
    if (tab < 0) continue
    const word = line.slice(0, tab)
    const pinyin = line.slice(tab + 1).trim().replace(/ü/g, 'v')
    const compact = pinyin.replace(/\s+/g, '')
    entries.push({ word, pinyin, compact, key: compact.replace(/\d/g, ''), rank: entries.length })
  }
  const sorted = entries.map((_, i) => i).sort((a, b) => (entries[a].key < entries[b].key ? -1 : entries[a].key > entries[b].key ? 1 : a - b))
  return { entries, sorted }
}

let dictPromise: Promise<ImeDict> | null = null
/** Tải từ điển (chỉ tải 1 lần, tách thành file riêng khi build). */
export function loadImeDict(): Promise<ImeDict> {
  dictPromise ??= import('../data/ime-dict.txt?raw').then((m) => parseDict(m.default))
  return dictPromise
}

/**
 * Chuẩn hoá chuỗi người dùng gõ: chữ thường, ü → v, thanh 0 → 5.
 * Khoảng trắng / dấu nháy được giữ lại dưới dạng "'" = ranh giới âm tiết (xi'an ≠ xian).
 */
export function normalizeImeInput(s: string): string {
  return normalizeUmlaut(s.toLowerCase())
    .replace(/ü/g, 'v')
    .replace(/[\s'’]+/g, "'")
    .replace(/^'+|'+$/g, '')
    .replace(/0/g, '5')
}

const countUnits = (s: string) => s.replace(/'/g, '').length

/** Biểu thức kiểm tra: mỗi chữ cái có thể theo sau bởi số thanh; số người dùng gõ phải khớp đúng. */
function toneRegex(input: string): RegExp {
  let re = ''
  for (const ch of input) {
    if (/[1-5]/.test(ch)) re = re.replace(/\[1-5\]\?$/, ch)
    else if (ch === "'") re = re.replace(/\[1-5\]\?$/, '[1-5]') // phải là ranh giới âm tiết
    else re += ch.replace(/[^a-z]/g, '') + '[1-5]?'
  }
  return new RegExp('^' + re)
}

function lowerBound(dict: ImeDict, key: string): number {
  let lo = 0
  let hi = dict.sorted.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (dict.entries[dict.sorted[mid]].key < key) lo = mid + 1
    else hi = mid
  }
  return lo
}

/** Các mục có key bắt đầu bằng `prefix` (hoặc đúng bằng nếu exact), khớp thanh điệu đã gõ. */
function lookup(dict: ImeDict, input: string, exact: boolean): ImeEntry[] {
  const key = input.replace(/[\d']/g, '')
  if (!key) return []
  const re = /[\d']/.test(input) ? toneRegex(input) : null
  const res: ImeEntry[] = []
  for (let i = lowerBound(dict, key); i < dict.sorted.length; i++) {
    const e = dict.entries[dict.sorted[i]]
    if (!e.key.startsWith(key)) break
    if (exact && e.key !== key) continue
    if (re && !re.test(e.compact)) continue
    res.push(e)
  }
  return res
}

export interface ImeCandidate extends ImeEntry {
  /** số ký tự (chữ cái + số, không tính khoảng trắng/nháy; "u:" = 1) được thay bằng chữ Hán khi chọn */
  consumed: number
}

export interface ImeSuggestion {
  candidates: ImeCandidate[]
}

/**
 * Gợi ý chữ Hán cho chuỗi pinyin, giống bộ gõ thật:
 * 1. Từ khớp toàn bộ chuỗi (vd "nihao" → 你好), rồi các từ bắt đầu bằng chuỗi đó.
 * 2. Sau đó là từ/chữ khớp phần đầu dài nhất (vd "nihao" → 你, 尼…; "woaini" → 我…),
 *    chọn xong thì phần còn lại vẫn nằm trong ô để gõ tiếp.
 */
export function suggest(dict: ImeDict, raw: string, limit = 9): ImeSuggestion {
  const input = normalizeImeInput(raw)
  if (!/[a-z]/.test(input)) return { candidates: [] }
  const seen = new Set<string>()
  const out: ImeCandidate[] = []
  const push = (list: ImeEntry[], consumed: number, max = limit) => {
    for (const e of [...list].sort((a, b) => a.rank - b.rank)) {
      if (out.length >= max) return
      if (seen.has(e.word)) continue
      seen.add(e.word)
      out.push({ ...e, consumed })
    }
  }
  const full = countUnits(input)
  push(lookup(dict, input, true), full)
  // Gợi ý theo tiền tố chỉ khi chuỗi đủ dài để không quá nhiễu
  if (input.replace(/[\d']/g, '').length >= 2) push(lookup(dict, input, false), full, Math.min(limit, out.length + 3))

  // Phần đầu dài nhất có từ khớp đúng
  for (let j = input.length - 1; j >= 1 && out.length < limit; j--) {
    const head = input.slice(0, j).replace(/'+$/, '')
    if (!head) continue
    const list = lookup(dict, head, true)
    if (list.length) {
      push(list, countUnits(head))
      break
    }
  }
  return { candidates: out }
}

/** Tách phần Latin (đang gõ pinyin) ở cuối ô nhập: "你ha" → { head: "你", tail: "ha" } */
export function splitLatinTail(value: string): { head: string; tail: string } {
  const m = value.match(/[a-zA-ZüÜvV:'’0-5\s]*$/)
  const tail = m ? m[0] : ''
  if (!/[a-zA-ZüÜ]/.test(tail)) return { head: value, tail: '' }
  return { head: value.slice(0, value.length - tail.length), tail: tail.trimStart() }
}

/** Thay phần đầu `consumed` ký tự (đã chuẩn hoá) của tail bằng chữ Hán; trả về phần tail còn lại. */
export function remainingTail(tail: string, consumed: number): string {
  // Duyệt chuỗi gốc, đếm số ký tự có nghĩa đã dùng (bỏ qua khoảng trắng/nháy; "u:" tính là 1)
  let used = 0
  let i = 0
  const s = tail
  while (i < s.length && used < consumed) {
    if (/[\s'’]/.test(s[i])) {
      i++
      continue
    }
    if ((s[i] === 'u' || s[i] === 'U') && s[i + 1] === ':') i += 2
    else i++
    used++
  }
  return s.slice(i).replace(/^[\s'’]+/, '')
}
