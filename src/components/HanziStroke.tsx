import { useEffect, useRef, useState } from 'react'
import HanziWriter from 'hanzi-writer'
import { Play } from 'lucide-react'

/** Animation thứ tự nét viết cho một chuỗi chữ Hán (lần lượt từng chữ). */
export default function HanziStroke({ text, size = 140, autoplay = true }: { text: string; size?: number; autoplay?: boolean }) {
  const chars = Array.from(text).filter((c) => /\p{Script=Han}/u.test(c))
  const refs = useRef<(HTMLDivElement | null)[]>([])
  const writers = useRef<HanziWriter[]>([])
  const [error, setError] = useState<string | null>(null)
  const [runId, setRunId] = useState(0)

  useEffect(() => {
    setError(null)
    writers.current = chars.map((ch, i) => {
      const el = refs.current[i]!
      el.innerHTML = ''
      return HanziWriter.create(el, ch, {
        width: size,
        height: size,
        padding: 6,
        showOutline: true,
        strokeAnimationSpeed: 1.2,
        delayBetweenStrokes: 180,
        strokeColor: '#dc2626',
        radicalColor: '#0f766e',
        outlineColor: '#e2e8f0',
        onLoadCharDataError: () => setError('Không tải được dữ liệu nét viết (cần có mạng lần đầu).'),
      })
    })
    return () => {
      writers.current = []
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, size])

  useEffect(() => {
    if (!autoplay && runId === 0) return
    let cancelled = false
    const run = async () => {
      for (const w of writers.current) w.hideCharacter()
      for (const w of writers.current) {
        if (cancelled) return
        await w.animateCharacter()
      }
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [runId, text, autoplay])

  if (!chars.length) return <p className="text-sm text-slate-500">Không có chữ Hán để hiển thị nét viết.</p>

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex flex-wrap justify-center gap-2">
        {chars.map((ch, i) => (
          <div
            key={`${ch}-${i}`}
            ref={(el) => {
              refs.current[i] = el
            }}
            className="rounded-xl border border-slate-200 bg-[linear-gradient(45deg,transparent_49.5%,#f1f5f9_49.5%,#f1f5f9_50.5%,transparent_50.5%),linear-gradient(-45deg,transparent_49.5%,#f1f5f9_49.5%,#f1f5f9_50.5%,transparent_50.5%)]"
            style={{ width: size, height: size }}
          />
        ))}
      </div>
      {error ? (
        <p className="text-sm text-amber-600">{error}</p>
      ) : (
        <button type="button" className="btn-secondary" onClick={() => setRunId((n) => n + 1)}>
          <Play size={16} /> Phát lại nét viết
        </button>
      )}
    </div>
  )
}
