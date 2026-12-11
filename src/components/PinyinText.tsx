import { useMemo } from 'react'
import { useSettings } from '../contexts/SettingsContext'
import { splitPinyin, syllablesOf, TONE_COLOR_CLASS, TONE_NAMES } from '../lib/tones'

/** Pinyin tô màu theo thanh điệu (tắt được trong Cài đặt). */
export function PinyinText({ text, className = '' }: { text: string; className?: string }) {
  const { settings } = useSettings()
  const parts = useMemo(() => (settings.toneColors ? splitPinyin(text) : null), [text, settings.toneColors])
  if (!parts) return <span className={`text-red-600 ${className}`}>{text}</span>
  return (
    <span className={className}>
      {parts.map((p, i) =>
        p.tone ? (
          <span key={i} className={TONE_COLOR_CLASS[p.tone]} title={TONE_NAMES[p.tone]}>
            {p.text}
          </span>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </span>
  )
}

/** Chữ Hán tô màu từng chữ theo thanh điệu (nếu số chữ khớp số âm tiết). */
export function HanziText({ hanzi, pinyin, className = '' }: { hanzi: string; pinyin: string; className?: string }) {
  const { settings } = useSettings()
  const colored = useMemo(() => {
    if (!settings.toneColors) return null
    const chars = Array.from(hanzi)
    const han = chars.filter((c) => /\p{Script=Han}/u.test(c))
    const syl = syllablesOf(pinyin)
    if (han.length !== syl.length) return null
    let k = 0
    return chars.map((c) => (/\p{Script=Han}/u.test(c) ? { c, tone: syl[k++].tone } : { c, tone: 0 }))
  }, [hanzi, pinyin, settings.toneColors])
  if (!colored) return <span className={`font-han ${className}`}>{hanzi}</span>
  return (
    <span className={`font-han ${className}`}>
      {colored.map((x, i) => (
        <span key={i} className={x.tone ? TONE_COLOR_CLASS[x.tone] : ''}>
          {x.c}
        </span>
      ))}
    </span>
  )
}

/** Chú thích màu thanh điệu */
export function ToneLegend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {[1, 2, 3, 4, 5].map((t) => (
        <span key={t} className={TONE_COLOR_CLASS[t]}>
          ● {TONE_NAMES[t]}
        </span>
      ))}
    </div>
  )
}
