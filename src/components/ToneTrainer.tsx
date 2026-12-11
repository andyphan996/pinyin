import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Play, RotateCcw, Volume2 } from 'lucide-react'
import { useWords } from '../contexts/WordsContext'
import { useSettings } from '../contexts/SettingsContext'
import { loadImeDict } from '../lib/ime'
import { numberToToneMarks } from '../lib/pinyin'
import { speak } from '../lib/speech'
import { syllablesOf, TONE_COLOR_CLASS, TONE_NAMES } from '../lib/tones'
import { loadToneStats, recordTone, resetToneStats, weakPatterns, type ToneStats } from '../lib/toneStats'
import { shuffle } from '../lib/words'
import { HanziText, PinyinText } from './PinyinText'
import VoiceWarning from './VoiceWarning'

interface Question {
  hanzi: string
  pinyin: string
  meaning?: string
  tones: number[]
}

type Source = 'mine' | 'common'
type Length = 1 | 2 | 0 // 0 = tất cả (1–3 âm tiết)

const ROUND = 20

/** Biến 1 từ thành câu hỏi nếu số chữ Hán khớp số âm tiết. */
function toQuestion(hanzi: string, pinyin: string, meaning?: string): Question | null {
  const han = Array.from(hanzi).filter((c) => /\p{Script=Han}/u.test(c))
  const syl = syllablesOf(pinyin)
  if (!han.length || han.length !== syl.length || han.length > 3) return null
  return { hanzi, pinyin, meaning, tones: syl.map((s) => s.tone) }
}

/**
 * Luyện nghe thanh điệu (kiểu "tone pairs"): nghe 1 từ, chọn thanh của từng âm tiết.
 * Thống kê theo mẫu thanh để luyện lại các cặp hay nhầm.
 */
export default function ToneTrainer() {
  const { words } = useWords()
  const { settings } = useSettings()
  const [source, setSource] = useState<Source>(words.length >= 10 ? 'mine' : 'common')
  const [length, setLength] = useState<Length>(2)
  const [weakOnly, setWeakOnly] = useState(false)
  const [common, setCommon] = useState<Question[] | null>(null)
  const [queue, setQueue] = useState<Question[] | null>(null)
  const [qi, setQi] = useState(0)
  const [answer, setAnswer] = useState<number[]>([])
  const [score, setScore] = useState(0)
  const [stats, setStats] = useState<ToneStats>(loadToneStats)
  const nextBtn = useRef<HTMLButtonElement>(null)

  // Từ thông dụng lấy từ từ điển bộ gõ (tải khi cần)
  useEffect(() => {
    if (source !== 'common' || common) return
    void loadImeDict().then((d) => {
      const list: Question[] = []
      const seen = new Set<string>()
      for (const e of d.entries) {
        if (list.length >= 4000) break
        if (seen.has(e.word)) continue
        seen.add(e.word)
        const q = toQuestion(e.word, numberToToneMarks(e.pinyin.replace(/v/g, 'ü')))
        if (q) list.push(q)
      }
      setCommon(list)
    })
  }, [source, common])

  const pool = useMemo(() => {
    const base =
      source === 'mine'
        ? words.map((w) => toQuestion(w.hanzi, w.pinyin, w.meaning_vi)).filter((q): q is Question => !!q)
        : (common ?? []).slice(0, length === 1 ? 1500 : 3000)
    const weak = new Set(weakPatterns(stats))
    return base.filter((q) => (length === 0 || q.tones.length === length) && (!weakOnly || weak.has(q.tones.join('-'))))
  }, [source, words, common, length, weakOnly, stats])

  const q = queue?.[qi]
  const done = !!q && answer.length === q.tones.length
  const correct = done && answer.every((t, i) => t === q.tones[i])

  const play = useCallback(() => q && speak(q.hanzi, settings.speechRate), [q, settings.speechRate])

  useEffect(() => {
    if (q) play()
    // chỉ phát khi sang câu mới
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qi, queue])

  const start = () => {
    setQueue(shuffle(pool).slice(0, ROUND))
    setQi(0)
    setAnswer([])
    setScore(0)
  }

  const choose = (tone: number) => {
    if (!q || done) return
    const next = [...answer, tone]
    setAnswer(next)
    if (next.length === q.tones.length) {
      const ok = next.every((t, i) => t === q.tones[i])
      if (ok) setScore((s) => s + 1)
      setStats((s) => recordTone(s, q.tones, ok))
      setTimeout(() => nextBtn.current?.focus(), 0)
    }
  }

  const next = () => {
    setAnswer([])
    setQi((i) => i + 1)
  }

  // Phím tắt: 1–5 chọn thanh, Backspace xoá, Space nghe lại, Enter câu tiếp
  useEffect(() => {
    if (!q) return
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'SELECT') return
      if (/^[1-5]$/.test(e.key)) choose(Number(e.key))
      else if (e.key === 'Backspace' && !done) setAnswer((a) => a.slice(0, -1))
      else if (e.key === ' ') {
        e.preventDefault()
        play()
      } else if (e.key === 'Enter' && done) {
        e.preventDefault()
        next()
      } else return
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const statRows = Object.entries(stats)
    .map(([k, v]) => ({ k, ...v, pct: Math.round((v.right / v.total) * 100) }))
    .sort((a, b) => a.pct - b.pct || b.total - a.total)

  // ---------- Màn hình chọn ----------
  if (!queue || qi >= queue.length) {
    const finished = !!queue && qi >= queue.length
    return (
      <div className="space-y-4">
        {finished && (
          <div className="card p-5 text-center">
            <div className="text-sm text-slate-500">Kết quả lượt vừa rồi</div>
            <div className="text-4xl font-bold">
              {score}/{queue!.length}
            </div>
          </div>
        )}
        <div className="card space-y-4 p-5">
          <p className="text-sm text-slate-600">
            Nghe một từ rồi chọn thanh điệu của từng âm tiết. Luyện theo <b>cặp thanh</b> (từ 2 âm tiết) giúp tai quen với cách thanh
            điệu thay đổi trong lời nói thật.
          </p>
          <VoiceWarning />
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="label">Nguồn từ</label>
              <select className="input" value={source} onChange={(e) => setSource(e.target.value as Source)}>
                <option value="mine">Từ vựng của tôi ({words.length})</option>
                <option value="common">Từ thông dụng</option>
              </select>
            </div>
            <div>
              <label className="label">Độ dài</label>
              <select className="input" value={length} onChange={(e) => setLength(Number(e.target.value) as Length)}>
                <option value={1}>1 âm tiết</option>
                <option value={2}>2 âm tiết (cặp thanh)</option>
                <option value={0}>Tất cả</option>
              </select>
            </div>
            <label className="flex cursor-pointer items-end gap-2 pb-2 text-sm">
              <input type="checkbox" className="h-4 w-4 accent-red-600" checked={weakOnly} onChange={(e) => setWeakOnly(e.target.checked)} />
              Chỉ luyện mẫu thanh yếu
            </label>
          </div>
          <button type="button" className="btn-primary w-full py-3" onClick={start} disabled={!pool.length} autoFocus>
            <Play size={18} />{' '}
            {source === 'common' && !common ? 'Đang tải từ điển…' : pool.length ? `Bắt đầu (${Math.min(ROUND, pool.length)} câu)` : 'Không có từ phù hợp'}
          </button>
          <p className="text-xs text-slate-400">
            Chấm theo thanh viết trong pinyin. Khi nói, thanh có thể biến đổi: hai thanh 3 liền nhau thì thanh đầu đọc như thanh 2 (你好 nǐ hǎo
            → ní hǎo); 不 và 一 cũng đổi thanh tuỳ chữ đứng sau.
          </p>
        </div>

        {statRows.length > 0 && (
          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <h3 className="font-semibold">Thống kê theo mẫu thanh</h3>
              <button
                type="button"
                className="btn-ghost py-1 text-xs"
                onClick={() => {
                  if (!confirm('Xoá toàn bộ thống kê luyện thanh?')) return
                  resetToneStats()
                  setStats({})
                }}
              >
                <RotateCcw size={14} /> Xoá
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-4">
              {statRows.map((r) => (
                <div key={r.k} className={`rounded-lg border p-2 text-center ${r.total >= 3 && r.pct < 80 ? 'border-red-200 bg-red-50' : 'border-slate-200'}`}>
                  <div className="font-semibold">
                    {r.k.split('-').map((t, i) => (
                      <span key={i} className={TONE_COLOR_CLASS[Number(t)]}>
                        {i > 0 && <span className="text-slate-300">+</span>}
                        {t === '5' ? 'nhẹ' : t}
                      </span>
                    ))}
                  </div>
                  <div className="text-xs text-slate-500">
                    {r.pct}% · {r.right}/{r.total}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    )
  }

  // ---------- Câu hỏi ----------
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-sm text-slate-500">
        <span>
          Câu {qi + 1}/{queue.length} · đúng {score}
        </span>
        <button type="button" className="btn-ghost py-1" onClick={() => setQueue(null)}>
          Dừng
        </button>
      </div>
      <div className="card flex flex-col items-center gap-5 p-6">
        <button type="button" className="btn-secondary rounded-full px-6 py-4 text-base" onClick={play} title="Nghe lại (Space)">
          <Volume2 size={22} /> Nghe lại
        </button>

        <div className="flex gap-3">
          {q!.tones.map((t, i) => {
            const a = answer[i]
            const state = !done || a === undefined ? '' : a === t ? 'border-emerald-400 bg-emerald-50' : 'border-red-400 bg-red-50'
            return (
              <div key={i} className={`flex h-16 w-16 flex-col items-center justify-center rounded-xl border-2 ${state || (i === answer.length ? 'border-red-300' : 'border-slate-200')}`}>
                <span className={`text-2xl font-bold ${a ? TONE_COLOR_CLASS[a] : 'text-slate-300'}`}>{a ? (a === 5 ? '·' : a) : '?'}</span>
                {done && a !== t && <span className={`text-xs ${TONE_COLOR_CLASS[t]}`}>đúng: {t === 5 ? 'nhẹ' : t}</span>}
              </div>
            )
          })}
        </div>

        {done ? (
          <div className="flex flex-col items-center gap-1 text-center">
            <div className={`text-sm font-semibold ${correct ? 'text-emerald-600' : 'text-red-600'}`}>{correct ? 'Chính xác!' : 'Chưa đúng'}</div>
            <HanziText hanzi={q!.hanzi} pinyin={q!.pinyin} className="text-5xl" />
            <PinyinText text={q!.pinyin} className="text-xl font-medium" />
            {q!.meaning && <div className="text-slate-600">{q!.meaning}</div>}
            <button ref={nextBtn} type="button" className="btn-primary mt-2" onClick={next}>
              Câu tiếp (Enter)
            </button>
          </div>
        ) : (
          <div className="grid w-full max-w-md grid-cols-5 gap-2">
            {[1, 2, 3, 4, 5].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => choose(t)}
                className={`flex flex-col items-center rounded-xl border border-slate-200 py-3 hover:bg-slate-50 ${TONE_COLOR_CLASS[t]}`}
                title={TONE_NAMES[t]}
              >
                <span className="text-xl font-bold">{t === 5 ? '·' : t}</span>
                <span className="text-[11px]">{numberToToneMarks(`ma${t}`)}</span>
              </button>
            ))}
          </div>
        )}
        {!done && <p className="text-xs text-slate-400">Phím 1–5 chọn thanh (5 = thanh nhẹ) · Backspace xoá · Space nghe lại</p>}
      </div>
    </div>
  )
}
