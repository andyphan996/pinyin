import { useMemo, useState } from 'react'
import { Play } from 'lucide-react'
import { useWords } from '../contexts/WordsContext'
import EmptyState from '../components/EmptyState'
import PracticeSession from '../components/PracticeSession'
import PracticeModePicker from '../components/PracticeModePicker'
import SpeakButton from '../components/SpeakButton'
import { formatRelative, reviewPriority } from '../lib/words'
import type { Word } from '../storage/types'
import { HanziText, PinyinText } from '../components/PinyinText'

const SIZES = [10, 20, 30, 50]

export default function ReviewPage() {
  const { words } = useWords()
  const [size, setSize] = useState(20)
  const [session, setSession] = useState<Word[] | null>(null)

  const ranked = useMemo(() => {
    const now = Date.now()
    return [...words].map((w) => ({ w, score: reviewPriority(w, now) })).sort((a, b) => b.score - a.score)
  }, [words])

  if (!words.length) return <EmptyState />
  if (session) return <PracticeSession title="Ôn tập" words={session} onExit={() => setSession(null)} />

  const top = ranked.slice(0, size)

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="card space-y-4 p-6">
        <div>
          <h1 className="text-xl font-semibold">Ôn tập thông minh</h1>
          <p className="mt-1 text-sm text-slate-500">
            Ưu tiên các từ bạn hay sai và các từ lâu rồi chưa ôn. Kết quả được cập nhật sau mỗi lượt luyện.
          </p>
        </div>
        <PracticeModePicker />
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-slate-600">Số từ:</span>
          {SIZES.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setSize(n)}
              className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${
                size === n ? 'border-red-500 bg-red-50 text-red-700' : 'border-slate-300 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {n}
            </button>
          ))}
          <button type="button" className="btn-primary ml-auto" onClick={() => setSession(top.map((r) => r.w))} autoFocus>
            <Play size={16} /> Ôn {top.length} từ này
          </button>
        </div>
      </div>

      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-2">Từ</th>
              <th className="hidden px-4 py-2 sm:table-cell">Nghĩa</th>
              <th className="px-4 py-2 text-center">Đúng / Sai</th>
              <th className="px-4 py-2">Lần ôn cuối</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {top.map(({ w }) => {
              const total = w.correct_count + w.wrong_count
              const rate = total ? Math.round((w.wrong_count / total) * 100) : null
              return (
                <tr key={w.id}>
                  <td className="px-4 py-2">
                    <div className="flex items-center gap-2">
                      <HanziText className="text-2xl" hanzi={w.hanzi} pinyin={w.pinyin} />
                      <PinyinText text={w.pinyin} />
                      <SpeakButton text={w.hanzi} className="p-1" size={14} />
                    </div>
                    <div className="text-slate-500 sm:hidden">{w.meaning_vi}</div>
                  </td>
                  <td className="hidden px-4 py-2 text-slate-600 sm:table-cell">{w.meaning_vi}</td>
                  <td className="px-4 py-2 text-center whitespace-nowrap">
                    <span className="text-emerald-600">{w.correct_count}</span> / <span className="text-red-600">{w.wrong_count}</span>
                    {rate !== null && <div className="text-xs text-slate-400">sai {rate}%</div>}
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap text-slate-500">{formatRelative(w.last_reviewed_at)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
