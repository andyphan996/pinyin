import * as XLSX from 'xlsx'
import type { Word } from '../storage/types'

/** Danh sách bài học (sắp xếp tự nhiên: Bài 2 < Bài 10). */
export function getLessons(words: Word[]): string[] {
  const set = new Set<string>()
  for (const w of words) if (w.lesson) set.add(w.lesson)
  return [...set].sort((a, b) => a.localeCompare(b, 'vi', { numeric: true, sensitivity: 'base' }))
}

export const ALL_LESSONS = '__all__'
export const NO_LESSON = '__none__'

export function filterByLesson(words: Word[], lesson: string): Word[] {
  if (lesson === ALL_LESSONS) return words
  if (lesson === NO_LESSON) return words.filter((w) => !w.lesson)
  return words.filter((w) => w.lesson === lesson)
}

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Khoá để nhận diện từ trùng (theo chữ Hán, bỏ khoảng trắng). */
export const dupKey = (hanzi: string) => hanzi.replace(/\s+/g, '')

/**
 * Điểm ưu tiên ôn tập: càng cao càng nên ôn.
 * Kết hợp tỉ lệ sai (có làm trơn) và số ngày chưa ôn.
 */
export function reviewPriority(w: Word, now = Date.now()): number {
  const total = w.correct_count + w.wrong_count
  const wrongRate = (w.wrong_count + 1) / (total + 2) // làm trơn Laplace: từ mới = 0.5
  const days = w.last_reviewed_at ? (now - new Date(w.last_reviewed_at).getTime()) / 86_400_000 : 30
  const staleness = Math.min(days / 7, 4) // tối đa 4 điểm (≈ 4 tuần)
  return wrongRate * 5 + staleness
}

export function formatRelative(iso: string | null): string {
  if (!iso) return 'chưa ôn'
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000)
  if (days <= 0) return 'hôm nay'
  if (days === 1) return 'hôm qua'
  if (days < 30) return `${days} ngày trước`
  const months = Math.floor(days / 30)
  return `${months} tháng trước`
}

export function exportWordsXlsx(words: Word[]) {
  const rows = words.map((w) => [
    w.hanzi,
    w.pinyin,
    w.meaning_vi,
    w.lesson ?? '',
    w.correct_count,
    w.wrong_count,
    w.last_reviewed_at ? new Date(w.last_reviewed_at).toLocaleString('vi-VN') : '',
  ])
  const ws = XLSX.utils.aoa_to_sheet([
    ['Hán tự', 'Pinyin', 'Nghĩa tiếng Việt', 'Bài học', 'Số lần đúng', 'Số lần sai', 'Lần ôn cuối'],
    ...rows,
  ])
  ws['!cols'] = [{ wch: 12 }, { wch: 18 }, { wch: 30 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 20 }]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Từ vựng')
  const date = new Date().toISOString().slice(0, 10)
  XLSX.writeFile(wb, `tu-vung-${date}.xlsx`)
}
