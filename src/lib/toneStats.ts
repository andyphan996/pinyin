/** Thống kê luyện nghe thanh điệu theo "mẫu thanh" (vd "3-4"), lưu trên máy. */
const KEY = 'hocpinyin:tone-stats'

export type ToneStats = Record<string, { right: number; total: number }>

export function loadToneStats(): ToneStats {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as ToneStats
  } catch {
    return {}
  }
}

export function recordTone(stats: ToneStats, pattern: number[], correct: boolean): ToneStats {
  const k = pattern.join('-')
  const cur = stats[k] ?? { right: 0, total: 0 }
  const next = { ...stats, [k]: { right: cur.right + (correct ? 1 : 0), total: cur.total + 1 } }
  localStorage.setItem(KEY, JSON.stringify(next))
  return next
}

export function resetToneStats() {
  localStorage.removeItem(KEY)
}

/** Các mẫu thanh yếu: đã luyện ≥ 3 lần và đúng < 80%. */
export function weakPatterns(stats: ToneStats): string[] {
  return Object.entries(stats)
    .filter(([, v]) => v.total >= 3 && v.right / v.total < 0.8)
    .map(([k]) => k)
}
