import { useEffect, useMemo, useState } from 'react'
import { SYLLABLES } from '../data/syllables'
import { useSettings } from '../contexts/SettingsContext'
import { loadImeDict, type ImeDict } from '../lib/ime'
import { numberToToneMarks } from '../lib/pinyin'
import { speak } from '../lib/speech'
import { TONE_COLOR_CLASS, TONE_NAMES } from '../lib/tones'
import VoiceWarning from './VoiceWarning'

const INITIALS = ['zh', 'ch', 'sh', 'b', 'p', 'm', 'f', 'd', 't', 'n', 'l', 'g', 'k', 'h', 'j', 'q', 'x', 'r', 'z', 'c', 's', 'y', 'w']
const ORDER = ['b', 'p', 'm', 'f', 'd', 't', 'n', 'l', 'g', 'k', 'h', 'j', 'q', 'x', 'zh', 'ch', 'sh', 'r', 'z', 'c', 's', 'y', 'w', '']
const GROUP_NOTE: Record<string, string> = {
  '': 'Không có phụ âm đầu',
  j: 'j, q, x chỉ đi với i, ü (ü viết thành u: ju = jü)',
  y: 'y, w: cách viết của âm tiết bắt đầu bằng i, u, ü',
  zh: 'Âm uốn lưỡi',
  z: 'Âm đầu lưỡi',
}
// Thán từ / âm hiếm, không đưa vào bảng
const SKIP = new Set(['m', 'n', 'ng', 'hm', 'hng', 'ei', 'o', 'lo', 'yo'])

const initialOf = (s: string) => INITIALS.find((i) => s.startsWith(i) && s.length > i.length) ?? ''
const display = (s: string) => s.replace(/v/g, 'ü')

/** Bảng âm tiết pinyin: bấm để nghe 4 thanh, mỗi thanh có một chữ ví dụ thông dụng. */
export default function PinyinChart() {
  const { settings } = useSettings()
  const [dict, setDict] = useState<ImeDict | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [filter, setFilter] = useState('')

  useEffect(() => {
    void loadImeDict().then(setDict)
  }, [])

  /** syllable → thanh → chữ ví dụ thông dụng nhất */
  const examples = useMemo(() => {
    const map = new Map<string, Record<number, string>>()
    if (!dict) return map
    for (const e of dict.entries) {
      if (Array.from(e.word).length !== 1) continue
      const t = Number(e.compact.at(-1))
      const rec = map.get(e.key) ?? {}
      if (!rec[t]) rec[t] = e.word // entries đã xếp theo tần suất
      map.set(e.key, rec)
    }
    return map
  }, [dict])

  const groups = useMemo(() => {
    const g = new Map<string, string[]>()
    const f = filter.trim().toLowerCase().replace(/ü|u:/g, 'v')
    for (const s of SYLLABLES) {
      if (SKIP.has(s)) continue
      if (f && !s.startsWith(f)) continue
      const ini = initialOf(s)
      g.set(ini, [...(g.get(ini) ?? []), s])
    }
    return ORDER.filter((k) => g.has(k)).map((k) => ({ initial: k, syllables: g.get(k)! }))
  }, [filter])

  const ex = selected ? examples.get(selected) : undefined

  return (
    <div className="space-y-4">
      <VoiceWarning />
      <div className="flex flex-wrap items-center gap-3">
        <input
          className="input w-48"
          placeholder="Lọc, vd: zh, xu…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          autoCapitalize="off"
          spellCheck={false}
        />
        <span className="text-sm text-slate-500">Bấm vào âm tiết để nghe 4 thanh.</span>
      </div>

      {selected && (
        <div className="card sticky top-16 z-10 p-4 shadow-md">
          <div className="mb-3 flex items-center justify-between">
            <div className="text-lg font-semibold">{display(selected)}</div>
            <button type="button" className="btn-ghost py-1 text-sm" onClick={() => setSelected(null)}>
              Đóng
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[1, 2, 3, 4].map((t) => {
              const ch = ex?.[t]
              return (
                <button
                  key={t}
                  type="button"
                  disabled={!ch}
                  onClick={() => ch && speak(ch, settings.speechRate)}
                  className="flex flex-col items-center rounded-xl border border-slate-200 p-3 hover:bg-slate-50 disabled:opacity-40"
                  title={ch ? `Nghe ${ch}` : 'Không có chữ thông dụng với thanh này'}
                >
                  <span className={`text-2xl font-semibold ${TONE_COLOR_CLASS[t]}`}>{numberToToneMarks(display(selected) + t)}</span>
                  <span className="font-han text-2xl">{ch ?? '—'}</span>
                  <span className="text-[11px] text-slate-400">{TONE_NAMES[t]}</span>
                </button>
              )
            })}
          </div>
          {!dict && <p className="mt-2 text-sm text-slate-500">Đang tải chữ ví dụ…</p>}
        </div>
      )}

      <div className="space-y-3">
        {groups.map(({ initial, syllables }) => (
          <div key={initial} className="card p-3">
            <div className="mb-2 flex items-baseline gap-2">
              <span className="w-8 text-lg font-bold text-red-600">{initial || '∅'}</span>
              {GROUP_NOTE[initial] && <span className="text-xs text-slate-400">{GROUP_NOTE[initial]}</span>}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {syllables.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setSelected(s)
                    const first = examples.get(s)
                    const ch = first?.[1] ?? first?.[2] ?? first?.[3] ?? first?.[4]
                    if (ch) speak(ch, settings.speechRate)
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-sm ${
                    selected === s ? 'border-red-500 bg-red-50 text-red-700' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {display(s)}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
