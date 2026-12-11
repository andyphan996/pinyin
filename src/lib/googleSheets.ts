import * as XLSX from 'xlsx'
import { parseCsv, sheetToRows, type SheetData } from './importer'

export interface SheetLinkInfo {
  id: string
  gid: string | null
}

/** Tách ID bảng tính và gid (tab) từ link Google Sheets. */
export function parseSheetUrl(url: string): SheetLinkInfo | null {
  const m = url.trim().match(/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,})/)
  if (!m || m[1] === 'e') return null
  const gidMatch = url.match(/[#&?]gid=(\d+)/)
  return { id: m[1], gid: gidMatch ? gidMatch[1] : null }
}

/** Link xuất CSV qua endpoint gviz. */
export function gvizCsvUrl(id: string, opts: { sheet?: string; gid?: string | null } = {}): string {
  const params = new URLSearchParams({ tqx: 'out:csv', headers: '1' })
  if (opts.sheet) params.set('sheet', opts.sheet)
  else if (opts.gid) params.set('gid', opts.gid)
  return `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?${params.toString()}`
}

export class SheetAccessError extends Error {
  kind: 'permission' | 'network' | 'invalid'
  constructor(kind: SheetAccessError['kind'], message: string) {
    super(message)
    this.kind = kind
  }
}

export const PERMISSION_HELP =
  'Không đọc được Google Sheets. Hãy mở bảng tính → bấm "Chia sẻ" → phần "Quyền truy cập chung" chọn ' +
  '"Bất kỳ ai có đường liên kết" với vai trò "Người xem", rồi thử lại. ' +
  'Nếu vẫn lỗi, bạn có thể vào Tệp → Tải xuống → Microsoft Excel (.xlsx) rồi kéo thả file vào đây.'

/** Tải 1 sheet dạng CSV qua gviz. */
export async function fetchSheetCsv(id: string, opts: { sheet?: string; gid?: string | null } = {}): Promise<string[][]> {
  let res: Response
  try {
    res = await fetch(gvizCsvUrl(id, opts), { credentials: 'omit' })
  } catch {
    // Lỗi CORS hoặc mất mạng đều rơi vào đây
    if (!navigator.onLine) throw new SheetAccessError('network', 'Bạn đang offline, không tải được Google Sheets.')
    throw new SheetAccessError('permission', PERMISSION_HELP)
  }
  const type = res.headers.get('content-type') ?? ''
  const text = await res.text()
  if (!res.ok || type.includes('text/html') || /^\s*<(!doctype|html)/i.test(text)) {
    if (res.status === 400 || res.status === 404) {
      throw new SheetAccessError('invalid', 'Không tìm thấy bảng tính hoặc tên sheet. Kiểm tra lại link/tên sheet.')
    }
    throw new SheetAccessError('permission', PERMISSION_HELP)
  }
  return parseCsv(text)
}

/**
 * Thử tải toàn bộ file dạng .xlsx để lấy danh sách sheet.
 * Google thường không cho phép (CORS) – khi đó trả về null và ta dùng gviz cho từng sheet.
 */
export async function tryFetchWorkbook(id: string): Promise<SheetData[] | null> {
  try {
    const res = await fetch(`https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx`, { credentials: 'omit' })
    if (!res.ok) return null
    const buf = await res.arrayBuffer()
    const wb = XLSX.read(buf, { type: 'array' })
    return wb.SheetNames.map((name) => ({ name, rows: sheetToRows(wb.Sheets[name]) }))
  } catch {
    return null
  }
}
