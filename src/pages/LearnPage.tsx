import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, PenLine, Shuffle, Volume2 } from 'lucide-react'
import { useWords } from '../contexts/WordsContext'
import { useSettings } from '../contexts/SettingsContext'
import LessonSelect from '../components/LessonSelect'
import EmptyState from '../components/EmptyState'
import HanziStroke from '../components/HanziStroke'
import Modal from '../components/Modal'
import { ALL_LESSONS, filterByLesson, shuffle } from '../lib/words'
import { speak, speechSupported } from '../lib/speech'
import { HanziText, PinyinText } from '../components/PinyinText'

/** Mức hỗ trợ: hiện hết / ẩn pinyin / ẩn nghĩa / chỉ hiện chữ Hán */
type Hide = 'none' | 'pinyin' | 'meaning' | 'both'
const HIDE_KEY = 'hocpinyin:learn-hide'

export default function LearnPage() {
  const { words } = useWords()
  const { settings } = useSettings()
  const [lesson, setLesson] = useState(ALL_LESSONS)
  const [order, setOrder] = useState<string[] | null>(null) // id theo thứ tự đã xáo
  const [index, setIndex] = useState(0)
  const [showStroke, setShowStroke] = useState(false)
  const [hide, setHideState] = useState<Hide>(() => (localStorage.getItem(HIDE_KEY) as Hide) || 'none')
  const setHide = (h: Hide) => {
    localStorage.setItem(HIDE_KEY, h)
    setHideState(h)
    setRevealed(false)
  }
  const hideAnswer = hide !== 'none'
  const [revealed, setRevealed] = useState(false)

  const list = useMemo(() => {
    const base = filterByLesson(words, lesson)
    if (!order) return base
    const map = new Map(base.map((w) => [w.id, w]))
    return order.map((id) => map.get(id)).filter((w): w is NonNullable<typeof w> => !!w)
  }, [words, lesson, order])

  const word = list[Math.min(index, list.length - 1)]

  const go = (d: number) => {
    if (!list.length) return
    setIndex((i) => (i + d + list.length) % list.length)
    setRevealed(false)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (showStroke || t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA') return
      if (e.key === 'ArrowRight') go(1)
      else if (e.key === 'ArrowLeft') go(-1)
      else if (e.key === ' ') {
        e.preventDefault()
        if (hideAnswer && !revealed) setRevealed(true)
        else if (word) speak(word.hanzi, settings.speechRate)
      } else if (e.key.toLowerCase() === 'v') setShowStroke(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!words.length) return <EmptyState />

  const showDetails = !hideAnswer || revealed
  const showPinyin = showDetails || hide === 'meaning'
  const showMeaning = showDetails || hide === 'pinyin'

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-semibold">Học từ mới</h1>
        <LessonSelect
          className="w-auto"
          value={lesson}
          onChange={(v) => {
            setLesson(v)
            setOrder(null)
            setIndex(0)
          }}
        />
        <button
          type="button"
          className={order ? 'btn-primary' : 'btn-secondary'}
          onClick={() => {
            setOrder(order ? null : shuffle(filterByLesson(words, lesson)).map((w) => w.id))
            setIndex(0)
          }}
          title="Xáo trộn thứ tự"
        >
          <Shuffle size={16} /> {order ? 'Đã xáo' : 'Xáo trộn'}
        </button>
        <select className="input w-auto" value={hide} onChange={(e) => setHide(e.target.value as Hide)} aria-label="Mức hỗ trợ">
          <option value="none">Hiện tất cả</option>
          <option value="pinyin">Ẩn pinyin</option>
          <option value="meaning">Ẩn nghĩa</option>
          <option value="both">Chỉ hiện chữ Hán</option>
        </select>
      </div>

      {word ? (
        <>
          <div
            className="card flex min-h-[340px] cursor-pointer flex-col items-center justify-center gap-3 p-8 text-center select-none"
            onClick={() => (hideAnswer && !revealed ? setRevealed(true) : undefined)}
          >
            {word.lesson && <span className="rounded-full bg-slate-100 px-3 py-0.5 text-xs text-slate-500">{word.lesson}</span>}
            {showPinyin ? (
              <HanziText hanzi={word.hanzi} pinyin={word.pinyin} className="text-7xl leading-tight font-medium text-slate-900 sm:text-8xl" />
            ) : (
              <div className="font-han text-7xl leading-tight font-medium text-slate-900 sm:text-8xl">{word.hanzi}</div>
            )}
            {showPinyin && <PinyinText text={word.pinyin} className="text-2xl font-medium" />}
            {showMeaning && <div className="text-lg text-slate-700">{word.meaning_vi}</div>}
            {!showDetails && (
              <div className="text-sm text-slate-400">
                Chạm (hoặc Space) để xem {hide === 'pinyin' ? 'pinyin' : hide === 'meaning' ? 'nghĩa' : 'pinyin và nghĩa'}
              </div>
            )}
            <div className="mt-2 flex gap-2">
              {speechSupported && (
                <button type="button" className="btn-secondary" onClick={(e) => { e.stopPropagation(); speak(word.hanzi, settings.speechRate) }}>
                  <Volume2 size={16} /> Phát âm
                </button>
              )}
              <button type="button" className="btn-secondary" onClick={(e) => { e.stopPropagation(); setShowStroke(true) }}>
                <PenLine size={16} /> Nét viết
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <button type="button" className="btn-secondary" onClick={() => go(-1)}>
              <ChevronLeft size={18} /> Trước
            </button>
            <span className="text-sm text-slate-500">
              {Math.min(index, list.length - 1) + 1} / {list.length}
            </span>
            <button type="button" className="btn-primary" onClick={() => go(1)}>
              Sau <ChevronRight size={18} />
            </button>
          </div>
          <p className="hidden text-center text-xs text-slate-400 sm:block">Phím tắt: ← → chuyển thẻ · Space phát âm · V xem nét viết</p>

          <Modal open={showStroke} onClose={() => setShowStroke(false)} title={`Nét viết: ${word.hanzi}`} wide>
            <HanziStroke text={word.hanzi} size={word.hanzi.length > 2 ? 120 : 160} />
          </Modal>
        </>
      ) : (
        <EmptyState message="Bài này chưa có từ nào." />
      )}
    </div>
  )
}
