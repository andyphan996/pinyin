import { useWords } from '../contexts/WordsContext'
import { ALL_LESSONS, NO_LESSON } from '../lib/words'

export default function LessonSelect({
  value,
  onChange,
  className = '',
}: {
  value: string
  onChange: (v: string) => void
  className?: string
}) {
  const { lessons, words } = useWords()
  const hasNoLesson = words.some((w) => !w.lesson)
  const count = (l: string) =>
    l === ALL_LESSONS ? words.length : l === NO_LESSON ? words.filter((w) => !w.lesson).length : words.filter((w) => w.lesson === l).length
  return (
    <select className={`input ${className}`} value={value} onChange={(e) => onChange(e.target.value)} aria-label="Chọn bài học">
      <option value={ALL_LESSONS}>Tất cả bài ({count(ALL_LESSONS)})</option>
      {lessons.map((l) => (
        <option key={l} value={l}>
          {l} ({count(l)})
        </option>
      ))}
      {hasNoLesson && <option value={NO_LESSON}>Chưa phân bài ({count(NO_LESSON)})</option>}
    </select>
  )
}
