import * as XLSX from 'xlsx'
import {
  containsHan,
  findPolyphonic,
  generatePinyin,
  normalizeStoredPinyin,
  type PolyphonicChar,
} from './pinyin'

export type FieldKey = 'hanzi' | 'pinyin' | 'meaning' | 'lesson'
export type ColumnMapping = Record<FieldKey, number | null>

export const FIELD_LABELS: Record<FieldKey, string> = {
  hanzi: 'Hán tự',
  pinyin: 'Pinyin',
  meaning: 'Nghĩa tiếng Việt',
  lesson: 'Bài học',
}

export interface SheetData {
  name: string
  rows: string[][]
}

/** Đưa tiêu đề về dạng không dấu, chữ thường để so sánh. */
export function normalizeHeader(s: string): string {
  return String(s ?? '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

const SYNONYMS: Record<FieldKey, string[]> = {
  hanzi: ['han tu', 'hanzi', 'chu han', 'chu', 'tu', 'tu vung', 'tu moi', 'chinese', 'character', 'characters', 'word', 'han', 'tieng trung', '汉字', '漢字', '中文', '词语', '生词', '单词'],
  pinyin: ['pinyin', 'phien am', 'phat am', 'am doc', 'cach doc', '拼音'],
  meaning: ['nghia', 'nghia tieng viet', 'tieng viet', 'y nghia', 'dich', 'dich nghia', 'nghia viet', 'meaning', 'vietnamese', 'translation', '意思', '越南语', '越南文'],
  lesson: ['bai', 'bai hoc', 'bai so', 'lesson', 'chuong', 'unit', 'chu de', 'topic', 'nhom', '课', '课文'],
}

/** Điểm khớp giữa 1 tiêu đề và 1 trường: 3 = trùng hoàn toàn, 2 = chứa cụm từ (theo từ), 0 = không. */
function scoreHeader(header: string, field: FieldKey): number {
  const h = normalizeHeader(header)
  if (!h) return 0
  let best = 0
  for (const syn of SYNONYMS[field]) {
    if (h === syn) return 3
    const padded = ` ${h} `
    // Cụm từ đứng riêng (theo ranh giới từ); với chữ Hán thì kiểm tra chứa.
    if (padded.includes(` ${syn} `) || (containsHan(syn) && h.includes(syn))) {
      // tránh "tu" khớp quá rộng: chỉ chấp nhận cụm ngắn nếu tiêu đề cũng ngắn
      if (syn.length <= 3 && h.split(' ').length > 2) continue
      best = Math.max(best, 2)
    }
  }
  return best
}

const FIELD_ORDER: FieldKey[] = ['pinyin', 'meaning', 'lesson', 'hanzi']

/** Nhận diện cột theo tên tiêu đề. Trả về chỉ số cột (hoặc null nếu không nhận ra). */
export function detectColumnsByHeader(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = { hanzi: null, pinyin: null, meaning: null, lesson: null }
  const candidates: { field: FieldKey; col: number; score: number }[] = []
  headers.forEach((h, col) => {
    for (const field of FIELD_ORDER) {
      const score = scoreHeader(h, field)
      if (score > 0) candidates.push({ field, col, score })
    }
  })
  // Gán tham lam theo điểm cao nhất, mỗi cột / trường chỉ dùng 1 lần
  candidates.sort((a, b) => b.score - a.score || FIELD_ORDER.indexOf(a.field) - FIELD_ORDER.indexOf(b.field) || a.col - b.col)
  const usedCols = new Set<number>()
  for (const c of candidates) {
    if (mapping[c.field] !== null || usedCols.has(c.col)) continue
    mapping[c.field] = c.col
    usedCols.add(c.col)
  }
  return mapping
}

const TONE_CHAR_RE = /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/i
const NUM_PINYIN_RE = /^[a-zü:v]+[0-5](\s*'?[a-zü:v]+[0-5]?)*$/i
/** Ký tự chỉ có trong tiếng Việt (không có trong pinyin). */
const VI_ONLY_RE = /[ăâđêôơưạảãẹẻẽếềểễệịỉĩọỏõốồổỗộớờởỡợụủũứừửữựỳỷỹýỵắằẳẵặấầẩẫậ]/i
const PINYIN_ONLY_CHARS_RE = /^[a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü'\s·-]+$/i

function looksLikePinyin(v: string): boolean {
  if (NUM_PINYIN_RE.test(v)) return true
  return TONE_CHAR_RE.test(v) && !VI_ONLY_RE.test(v) && PINYIN_ONLY_CHARS_RE.test(v)
}

/** Nhận diện cột dựa vào nội dung (dùng khi không có/không nhận ra tiêu đề). */
export function detectColumnsByContent(rows: string[][]): ColumnMapping {
  const mapping: ColumnMapping = { hanzi: null, pinyin: null, meaning: null, lesson: null }
  const sample = rows.slice(0, 50)
  const width = Math.max(0, ...sample.map((r) => r.length))
  const stats = Array.from({ length: width }, () => ({ han: 0, pinyin: 0, text: 0, short: 0, filled: 0 }))
  for (const row of sample) {
    for (let c = 0; c < width; c++) {
      const v = String(row[c] ?? '').trim()
      if (!v) continue
      const s = stats[c]
      s.filled++
      if (containsHan(v)) s.han++
      else if (v.length <= 12 && /\d/.test(v) && !NUM_PINYIN_RE.test(v)) s.short++
      else {
        s.text++ // mọi chữ Latin đều có thể là nghĩa
        if (looksLikePinyin(v)) s.pinyin++
      }
    }
  }
  const pick = (key: 'han' | 'pinyin' | 'text' | 'short', exclude: Set<number>) => {
    let best = -1
    let bestRatio = 0.5
    stats.forEach((s, c) => {
      if (exclude.has(c) || s.filled === 0) return
      const ratio = s[key] / s.filled
      if (ratio > bestRatio) {
        bestRatio = ratio
        best = c
      }
    })
    if (best >= 0) exclude.add(best)
    return best >= 0 ? best : null
  }
  const used = new Set<number>()
  mapping.hanzi = pick('han', used)
  // Nghĩa tiếng Việt: chọn trước cột có nhiều ký tự "thuần Việt" nhất
  const viScore = Array.from({ length: width }, (_, c) =>
    sample.filter((r) => VI_ONLY_RE.test(String(r[c] ?? ''))).length,
  )
  const viCol = viScore.reduce((best, n, c) => (n > 0 && !used.has(c) && (best < 0 || n > viScore[best]) ? c : best), -1)
  if (viCol >= 0) {
    mapping.meaning = viCol
    used.add(viCol)
  }
  mapping.pinyin = pick('pinyin', used)
  if (mapping.meaning === null) mapping.meaning = pick('text', used)
  mapping.lesson = pick('short', used)
  return mapping
}

export interface DetectResult {
  mapping: ColumnMapping
  hasHeader: boolean
  /** Đã nhận ra đủ cột bắt buộc (Hán tự + Nghĩa) hay chưa */
  complete: boolean
}

/** Tự nhận diện cột: ưu tiên tiêu đề ở dòng đầu, nếu không được thì đoán theo nội dung. */
export function detectColumns(rows: string[][]): DetectResult {
  const header = rows[0] ?? []
  const byHeader = detectColumnsByHeader(header)
  const headerHits = Object.values(byHeader).filter((v) => v !== null).length
  if (byHeader.hanzi !== null || headerHits >= 2) {
    // Bổ sung cột còn thiếu dựa trên nội dung
    const byContent = detectColumnsByContent(rows.slice(1))
    const used = new Set(Object.values(byHeader).filter((v): v is number => v !== null))
    for (const f of ['hanzi', 'pinyin', 'meaning'] as FieldKey[]) {
      const c = byContent[f]
      if (byHeader[f] === null && c !== null && !used.has(c)) {
        byHeader[f] = c
        used.add(c)
      }
    }
    return { mapping: byHeader, hasHeader: true, complete: byHeader.hanzi !== null && byHeader.meaning !== null }
  }
  const byContent = detectColumnsByContent(rows)
  return { mapping: byContent, hasHeader: false, complete: byContent.hanzi !== null && byContent.meaning !== null }
}

/** Đọc file .xlsx/.xls/.csv thành danh sách sheet (mỗi ô là chuỗi). */
export function parseWorkbook(data: ArrayBuffer | string, isCsvText = false): SheetData[] {
  const wb = isCsvText
    ? XLSX.read(data as string, { type: 'string', raw: true })
    : XLSX.read(data, { type: 'array' })
  return wb.SheetNames.map((name) => ({ name, rows: sheetToRows(wb.Sheets[name]) }))
}

export function sheetToRows(ws: XLSX.WorkSheet): string[][] {
  const raw = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '', raw: false, blankrows: false })
  return raw
    .map((r) => r.map((c) => String(c ?? '').trim()))
    .filter((r) => r.some((c) => c !== ''))
}

/** Đọc CSV (ví dụ tải từ Google Sheets). */
export function parseCsv(text: string): string[][] {
  return parseWorkbook(text.replace(/^﻿/, ''), true)[0]?.rows ?? []
}

export interface DraftRow {
  key: string
  hanzi: string
  pinyin: string
  meaning: string
  lesson: string
  /** pinyin được tự sinh (không có trong file) */
  pinyinAuto: boolean
  /** pinyin trong file nhập kiểu số và đã được chuyển sang dạng dấu */
  pinyinConverted: boolean
  polyphonic: PolyphonicChar[]
  errors: string[]
  /** Dòng gốc trong file (tính từ 1) */
  sourceRow: number
}

let keySeq = 0
const nextKey = () => `r${Date.now().toString(36)}${(keySeq++).toString(36)}`

/** Tạo/cập nhật thông tin phụ (pinyin tự sinh, chữ đa âm, lỗi) cho 1 dòng. */
export function finalizeDraft(
  base: Pick<DraftRow, 'hanzi' | 'pinyin' | 'meaning' | 'lesson' | 'sourceRow'> & Partial<DraftRow>,
  opts: { regeneratePinyin?: boolean } = {},
): DraftRow {
  const hanzi = base.hanzi.trim()
  let pinyin = base.pinyin.trim()
  let pinyinAuto = base.pinyinAuto ?? false
  let pinyinConverted = base.pinyinConverted ?? false
  if (!pinyin || opts.regeneratePinyin) {
    pinyin = generatePinyin(hanzi)
    pinyinAuto = pinyin !== ''
    pinyinConverted = false
  } else {
    const normalized = normalizeStoredPinyin(pinyin)
    if (normalized !== pinyin) pinyinConverted = /\d/.test(pinyin) || pinyinConverted
    pinyin = normalized
  }
  const errors: string[] = []
  if (!hanzi) errors.push('Thiếu chữ Hán')
  else if (!containsHan(hanzi)) errors.push('Cột Hán tự không chứa chữ Hán')
  if (!pinyin) errors.push('Thiếu pinyin')
  else if (/\d/.test(pinyin)) errors.push('Pinyin có số không hợp lệ')
  if (!base.meaning.trim()) errors.push('Thiếu nghĩa tiếng Việt')
  return {
    key: base.key ?? nextKey(),
    hanzi,
    pinyin,
    meaning: base.meaning.trim(),
    lesson: base.lesson.trim(),
    pinyinAuto,
    pinyinConverted,
    polyphonic: pinyinAuto ? findPolyphonic(hanzi) : [],
    errors,
    sourceRow: base.sourceRow,
  }
}

/** Chuyển các dòng của sheet thành danh sách dòng nháp theo cách ánh xạ cột. */
export function rowsToDrafts(rows: string[][], mapping: ColumnMapping, hasHeader: boolean): DraftRow[] {
  const get = (r: string[], c: number | null) => (c === null ? '' : String(r[c] ?? '').trim())
  const start = hasHeader ? 1 : 0
  const drafts: DraftRow[] = []
  for (let i = start; i < rows.length; i++) {
    const r = rows[i]
    const hanzi = get(r, mapping.hanzi)
    const pinyin = get(r, mapping.pinyin)
    const meaning = get(r, mapping.meaning)
    const lesson = get(r, mapping.lesson)
    if (!hanzi && !pinyin && !meaning) continue // bỏ dòng trống
    drafts.push(finalizeDraft({ hanzi, pinyin, meaning, lesson, sourceRow: i + 1 }))
  }
  return drafts
}

export const TEMPLATE_HEADERS = ['Hán tự', 'Pinyin', 'Nghĩa tiếng Việt', 'Bài học']
export const TEMPLATE_ROWS = [
  ['你好', 'nǐ hǎo', 'xin chào', 'Bài 1'],
  ['谢谢', 'xie4 xie5', 'cảm ơn', 'Bài 1'],
  ['老师', '', 'giáo viên, thầy cô', 'Bài 1'],
  ['学生', 'xué sheng', 'học sinh', 'Bài 2'],
  ['银行', 'yín háng', 'ngân hàng', 'Bài 2'],
  ['朋友', 'peng2you5', 'bạn bè', 'Bài 2'],
]

/** Tạo và tải về file mẫu .xlsx */
export function downloadTemplate() {
  const ws = XLSX.utils.aoa_to_sheet([TEMPLATE_HEADERS, ...TEMPLATE_ROWS])
  ws['!cols'] = [{ wch: 12 }, { wch: 16 }, { wch: 28 }, { wch: 10 }]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Từ vựng')
  XLSX.writeFile(wb, 'mau-tu-vung.xlsx')
}
