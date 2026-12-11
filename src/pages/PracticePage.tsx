import { useState } from 'react'
import { Play } from 'lucide-react'
import { useWords } from '../contexts/WordsContext'
import { useSettings } from '../contexts/SettingsContext'
import LessonSelect from '../components/LessonSelect'
import EmptyState from '../components/EmptyState'
import PracticeSession from '../components/PracticeSession'
import PracticeModePicker from '../components/PracticeModePicker'
import { ALL_LESSONS, filterByLesson, shuffle } from '../lib/words'
import type { Word } from '../storage/types'

const SIZES = [5, 10, 20, 30, 50, 0]

export default function PracticePage() {
  const { words } = useWords()
  const { settings, update } = useSettings()
  const [lesson, setLesson] = useState(ALL_LESSONS)
  const [session, setSession] = useState<Word[] | null>(null)

  if (!words.length) return <EmptyState />
  if (session) return <PracticeSession key={session.map((w) => w.id).join()} words={session} onExit={() => setSession(null)} />

  const pool = filterByLesson(words, lesson)
  const start = () => {
    const list = shuffle(pool)
    setSession(settings.practiceSize ? list.slice(0, settings.practiceSize) : list)
  }

  return (
    <div className="mx-auto max-w-xl">
      <form
        className="card space-y-5 p-6"
        onSubmit={(e) => {
          e.preventDefault()
          start()
        }}
      >
        <div>
          <h1 className="text-xl font-semibold">Luyện tập pinyin</h1>
          <p className="mt-1 text-sm text-slate-500">Gõ pinyin rồi bấm Enter để kiểm tra.</p>
        </div>
        <PracticeModePicker />
        <div>
          <label className="label">Bài học</label>
          <LessonSelect value={lesson} onChange={setLesson} />
        </div>
        <div>
          <label className="label">Số từ mỗi lượt</label>
          <div className="flex flex-wrap gap-2">
            {SIZES.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => update({ practiceSize: n })}
                className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${
                  settings.practiceSize === n ? 'border-red-500 bg-red-50 text-red-700' : 'border-slate-300 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {n === 0 ? 'Tất cả' : n}
              </button>
            ))}
          </div>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="h-4 w-4 accent-red-600"
            checked={settings.requireTones}
            onChange={(e) => update({ requireTones: e.target.checked })}
          />
          Bắt buộc đúng thanh điệu
        </label>
        <button className="btn-primary w-full py-3 text-base" disabled={!pool.length} autoFocus>
          <Play size={18} /> Bắt đầu ({settings.practiceSize ? Math.min(settings.practiceSize, pool.length) : pool.length} từ, thứ tự ngẫu nhiên)
        </button>
        <p className="text-center text-xs text-slate-400">
          Gõ được cả <b>ni3hao3</b> hay <b>nǐ hǎo</b>; “v” = ü; thanh nhẹ ghi 5, 0 hoặc bỏ trống.
        </p>
      </form>
    </div>
  )
}
