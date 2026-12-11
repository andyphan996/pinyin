import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import {
  detectColumns,
  detectColumnsByContent,
  detectColumnsByHeader,
  finalizeDraft,
  normalizeHeader,
  parseCsv,
  parseWorkbook,
  rowsToDrafts,
  TEMPLATE_HEADERS,
  TEMPLATE_ROWS,
} from './importer'
import { gvizCsvUrl, parseSheetUrl } from './googleSheets'

describe('normalizeHeader', () => {
  it('bỏ dấu tiếng Việt, chữ thường', () => {
    expect(normalizeHeader('  Hán TỰ ')).toBe('han tu')
    expect(normalizeHeader('Nghĩa tiếng Việt')).toBe('nghia tieng viet')
    expect(normalizeHeader('Đọc')).toBe('doc')
    expect(normalizeHeader('Bài học (số)')).toBe('bai hoc so')
  })
})

describe('detectColumnsByHeader', () => {
  it('nhận diện tiêu đề tiếng Việt', () => {
    expect(detectColumnsByHeader(['Hán tự', 'Pinyin', 'Nghĩa tiếng Việt', 'Bài học'])).toEqual({
      hanzi: 0, pinyin: 1, meaning: 2, lesson: 3,
    })
  })
  it('nhận diện tiêu đề khác thứ tự và cách viết', () => {
    expect(detectColumnsByHeader(['Bài', 'Nghĩa', 'Phiên âm', 'Chữ Hán'])).toEqual({
      hanzi: 3, pinyin: 2, meaning: 1, lesson: 0,
    })
    expect(detectColumnsByHeader(['lesson', 'hanzi', 'pinyin', 'meaning'])).toEqual({
      hanzi: 1, pinyin: 2, meaning: 3, lesson: 0,
    })
    expect(detectColumnsByHeader(['STT', '汉字', '拼音', 'Tiếng Việt'])).toEqual({
      hanzi: 1, pinyin: 2, meaning: 3, lesson: null,
    })
  })
  it('trả về null khi không nhận ra', () => {
    expect(detectColumnsByHeader(['A', 'B', 'C'])).toEqual({ hanzi: null, pinyin: null, meaning: null, lesson: null })
  })
})

describe('detectColumnsByContent / detectColumns', () => {
  const noHeader = [
    ['你好', 'nǐ hǎo', 'xin chào', '1'],
    ['谢谢', 'xie4 xie5', 'cảm ơn', '1'],
    ['老师', 'lǎo shī', 'giáo viên', '2'],
  ]
  it('đoán cột theo nội dung khi không có tiêu đề', () => {
    expect(detectColumnsByContent(noHeader)).toEqual({ hanzi: 0, pinyin: 1, meaning: 2, lesson: 3 })
    const r = detectColumns(noHeader)
    expect(r.hasHeader).toBe(false)
    expect(r.complete).toBe(true)
  })
  it('ưu tiên tiêu đề nếu có', () => {
    const r = detectColumns([['Nghĩa', 'Hán tự', 'Ghi chú'], ['xin chào', '你好', '']])
    expect(r.hasHeader).toBe(true)
    expect(r.mapping.hanzi).toBe(1)
    expect(r.mapping.meaning).toBe(0)
    expect(r.mapping.pinyin).toBe(null)
    expect(r.complete).toBe(true)
  })
  it('báo chưa đủ khi không nhận ra cột', () => {
    const r = detectColumns([['a', 'b'], ['1', '2']])
    expect(r.complete).toBe(false)
  })
})

describe('rowsToDrafts', () => {
  const rows = [
    ['Hán tự', 'Pinyin', 'Nghĩa tiếng Việt', 'Bài học'],
    ['你好', 'ni3 hao3', 'xin chào', 'Bài 1'],
    ['银行', '', 'ngân hàng', 'Bài 2'],
    ['', '', '', ''],
    ['老师', 'lǎo shī', '', 'Bài 1'],
    ['hello', '', 'xin chào', ''],
  ]
  const drafts = rowsToDrafts(rows, { hanzi: 0, pinyin: 1, meaning: 2, lesson: 3 }, true)

  it('bỏ dòng tiêu đề và dòng trống', () => {
    expect(drafts.map((d) => d.hanzi)).toEqual(['你好', '银行', '老师', 'hello'])
    expect(drafts[0].sourceRow).toBe(2)
  })
  it('chuyển pinyin số sang dấu', () => {
    expect(drafts[0].pinyin).toBe('nǐ hǎo')
    expect(drafts[0].pinyinConverted).toBe(true)
    expect(drafts[0].pinyinAuto).toBe(false)
    expect(drafts[0].errors).toEqual([])
  })
  it('tự sinh pinyin khi thiếu và đánh dấu chữ đa âm', () => {
    expect(drafts[1].pinyin).toBe('yín háng')
    expect(drafts[1].pinyinAuto).toBe(true)
    expect(drafts[1].polyphonic.map((p) => p.char)).toEqual(['行'])
  })
  it('báo lỗi khi thiếu dữ liệu', () => {
    expect(drafts[2].errors).toContain('Thiếu nghĩa tiếng Việt')
    expect(drafts[3].errors).toContain('Cột Hán tự không chứa chữ Hán')
  })
  it('finalizeDraft tạo lại pinyin khi sửa chữ Hán', () => {
    const d = finalizeDraft({ ...drafts[1], hanzi: '学生' }, { regeneratePinyin: true })
    expect(d.pinyin).toBe('xué shēng')
    expect(d.key).toBe(drafts[1].key)
  })
})

describe('đọc file', () => {
  it('parseCsv đọc UTF-8, dấu phẩy trong ngoặc kép', () => {
    const rows = parseCsv('﻿"Hán tự","Pinyin","Nghĩa"\n"你好","nǐ hǎo","xin chào, chào bạn"\n')
    expect(rows).toEqual([
      ['Hán tự', 'Pinyin', 'Nghĩa'],
      ['你好', 'nǐ hǎo', 'xin chào, chào bạn'],
    ])
  })
  it('parseWorkbook đọc nhiều sheet trong .xlsx', () => {
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([TEMPLATE_HEADERS, ...TEMPLATE_ROWS]), 'Bài 1')
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['汉字', '意思'], ['猫', 'con mèo']]), 'Bài 2')
    const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
    const sheets = parseWorkbook(buf)
    expect(sheets.map((s) => s.name)).toEqual(['Bài 1', 'Bài 2'])
    expect(sheets[0].rows).toHaveLength(TEMPLATE_ROWS.length + 1)
    const det = detectColumns(sheets[1].rows)
    expect(det.mapping.hanzi).toBe(0)
    expect(det.mapping.meaning).toBe(1)
  })
  it('file mẫu nhập được không lỗi', () => {
    const det = detectColumns([TEMPLATE_HEADERS, ...TEMPLATE_ROWS])
    const drafts = rowsToDrafts([TEMPLATE_HEADERS, ...TEMPLATE_ROWS], det.mapping, det.hasHeader)
    expect(drafts.every((d) => d.errors.length === 0)).toBe(true)
  })
})

describe('Google Sheets link', () => {
  it('tách id và gid', () => {
    expect(parseSheetUrl('https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789/edit#gid=12345')).toEqual({
      id: '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789',
      gid: '12345',
    })
    expect(parseSheetUrl('https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789/edit?usp=sharing')?.gid).toBe(null)
    expect(parseSheetUrl('https://example.com')).toBe(null)
  })
  it('tạo link gviz CSV', () => {
    expect(gvizCsvUrl('ID', { sheet: 'Bài 1' })).toBe(
      'https://docs.google.com/spreadsheets/d/ID/gviz/tq?tqx=out%3Acsv&headers=1&sheet=B%C3%A0i+1',
    )
  })
})
