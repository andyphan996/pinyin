import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Check, Eye, RotateCcw, X, ArrowLeft, Trophy, Volume2 } from 'lucide-react'
import type { Word } from '../storage/types'
import { useWords } from '../contexts/WordsContext'
import { useSettings, type PracticeMode } from '../contexts/SettingsContext'
import { checkAnswer, TONE_NAMES, type Syllable } from '../lib/tones'
import { speak } from '../lib/speech'
import { shuffle } from '../lib/words'
import Modal from './Modal'
import HanziStroke from './HanziStroke'
import SpeakButton from './SpeakButton'
import { HanziText, PinyinText } from './PinyinText'
import VoiceWarning from './VoiceWarning'

type Status = 'pending' | 'wrong' | 'correct' | 'revealed'

interface Item {
  word: Word
  input: string
  status: Status
  /** đã sai ít nhất 1 lần hoặc đã xem đáp án */
  mistake: boolean
  attempts: number
  /** phản hồi khi đúng âm nhưng sai thanh (hoặc lưu ý thanh khi không bắt buộc thanh) */
  toneIssue?: { expected: Syllable; got: Syllable }[]
  toneIssueKind?: 'error' | 'note'
}

const PROMPT_LABEL: Record<PracticeMode, string> = { meaning: 'Tiếng Việt', hanzi: 'Chữ Hán', listen: 'Nghe' }
const ANSWER_LABEL: Record<PracticeMode, string> = { meaning: 'Chữ Hán', hanzi: 'Nghĩa', listen: 'Đáp án' }

const makeItems = (words: Word[]): Item[] => words.map((word) => ({ word, input: '', status: 'pending', mistake: false, attempts: 0 }))

export default function PracticeSession({ words, onExit, title = 'Luyện tập' }: { words: Word[]; onExit: () => void; title?: string }) {
  const { repo } = useWords()
  const { settings, update } = useSettings()
  const mode = settings.practiceMode
  const [items, setItems] = useState<Item[]>(() => makeItems(words))
  const [round, setRound] = useState(1)
  const [strokeWord, setStrokeWord] = useState<Word | null>(null)
  const [shake, setShake] = useState<number | null>(null)
  const inputs = useRef<(HTMLInputElement | null)[]>([])
  const finishRef = useRef<HTMLButtonElement | null>(null)

  const resolved = (s: Status) => s === 'correct' || s === 'revealed'
  const doneCount = items.filter((i) => resolved(i.status)).length
  const finished = items.length > 0 && doneCount === items.length
  const firstTryCorrect = items.filter((i) => i.status === 'correct' && !i.mistake).length
  const wrongItems = useMemo(() => items.filter((i) => i.mistake), [items])

  useEffect(() => {
    inputs.current[0]?.focus()
  }, [round])

  useEffect(() => {
    if (finished) setTimeout(() => finishRef.current?.focus(), 50)
  }, [finished])

  /** Đưa con trỏ tới dòng chưa làm tiếp theo (vòng lại từ đầu nếu cần). */
  const focusNext = (from: number) => {
    const n = items.length
    for (let k = 1; k < n; k++) {
      const j = (from + k) % n
      if (!resolved(items[j].status)) {
        const el = inputs.current[j]
        el?.focus()
        el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
        return
      }
    }
  }

  const setItem = (idx: number, patch: Partial<Item>) =>
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)))

  const check = (idx: number) => {
    const it = items[idx]
    if (resolved(it.status)) {
      focusNext(idx)
      return
    }
    if (!it.input.trim()) return
    const res = checkAnswer(it.input, it.word.pinyin, settings.requireTones)
    if (res.kind === 'correct') {
      setItem(idx, {
        status: 'correct',
        attempts: it.attempts + 1,
        toneIssue: res.toneNote?.length ? res.toneNote : undefined,
        toneIssueKind: res.toneNote?.length ? 'note' : undefined,
      })
      repo.recordResults([{ id: it.word.id, correct: !it.mistake }])
      if (settings.autoSpeak) speak(it.word.hanzi, settings.speechRate)
      // chuyển xuống dòng tiếp theo chưa làm
      setTimeout(() => focusNext(idx), 0)
    } else {
      setItem(idx, {
        status: 'wrong',
        mistake: true,
        attempts: it.attempts + 1,
        toneIssue: res.kind === 'tone' ? res.wrong : undefined,
        toneIssueKind: res.kind === 'tone' ? 'error' : undefined,
      })
      setShake(idx)
      setTimeout(() => setShake(null), 400)
      inputs.current[idx]?.select()
    }
  }

  const reveal = (idx: number) => {
    const it = items[idx]
    if (resolved(it.status)) return
    setItem(idx, { status: 'revealed', mistake: true })
    repo.recordResults([{ id: it.word.id, correct: false }])
    if (settings.autoSpeak) speak(it.word.hanzi, settings.speechRate)
    inputs.current[idx]?.focus()
  }

  const onKeyDown = (idx: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && e.shiftKey) {
      e.preventDefault()
      speak(items[idx].word.hanzi, settings.speechRate)
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      reveal(idx)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      check(idx)
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      inputs.current[Math.min(idx + 1, items.length - 1)]?.focus()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      inputs.current[Math.max(idx - 1, 0)]?.focus()
    } else if (e.key === 'F2' || (e.altKey && e.key.toLowerCase() === 'v')) {
      e.preventDefault()
      if (resolved(items[idx].status)) setStrokeWord(items[idx].word)
    }
  }

  const restart = (list: Word[]) => {
    setItems(makeItems(shuffle(list)))
    setRound((r) => r + 1)
  }

  const rowColor = (s: Status) =>
    s === 'correct'
      ? 'border-emerald-400 bg-emerald-50 text-emerald-800 focus:border-emerald-500 focus:ring-emerald-100'
      : s === 'wrong'
        ? 'border-red-400 bg-red-50 text-red-800 focus:border-red-500 focus:ring-red-100'
        : s === 'revealed'
          ? 'border-amber-400 bg-amber-50 text-amber-800 focus:border-amber-500 focus:ring-amber-100'
          : ''

  if (finished) {
    const pct = Math.round((firstTryCorrect / items.length) * 100)
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="card p-6 text-center">
          <Trophy className="mx-auto mb-2 text-amber-500" size={40} />
          <h2 className="text-xl font-semibold">Hoàn thành lượt {round > 1 ? `(lượt ${round})` : ''}</h2>
          <div className="my-3 text-5xl font-bold text-slate-900">
            {firstTryCorrect}/{items.length}
          </div>
          <div className="mx-auto h-2 max-w-xs overflow-hidden rounded-full bg-slate-100">
            <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-2 text-sm text-slate-500">{pct}% đúng ngay lần đầu</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {wrongItems.length > 0 && (
              <button ref={finishRef} type="button" className="btn-primary" onClick={() => restart(wrongItems.map((i) => i.word))}>
                <RotateCcw size={16} /> Luyện lại các từ sai ({wrongItems.length})
              </button>
            )}
            <button
              ref={wrongItems.length ? undefined : finishRef}
              type="button"
              className={wrongItems.length ? 'btn-secondary' : 'btn-primary'}
              onClick={() => restart(words)}
            >
              <RotateCcw size={16} /> Luyện lại cả lượt
            </button>
            <button type="button" className="btn-secondary" onClick={onExit}>
              <ArrowLeft size={16} /> Chọn lượt mới
            </button>
          </div>
        </div>
        {wrongItems.length > 0 && (
          <div className="card overflow-hidden">
            <h3 className="border-b border-slate-100 px-4 py-3 font-semibold">Các từ sai</h3>
            <ul className="divide-y divide-slate-100">
              {wrongItems.map(({ word }) => (
                <li key={word.id} className="flex items-center gap-4 px-4 py-3">
                  <button type="button" className="font-han text-3xl" onClick={() => setStrokeWord(word)} title="Xem nét viết">
                    {word.hanzi}
                  </button>
                  <div className="min-w-0 flex-1">
                    <PinyinText text={word.pinyin} className="font-medium" />
                    <div className="truncate text-sm text-slate-600">{word.meaning_vi}</div>
                  </div>
                  <SpeakButton text={word.hanzi} />
                </li>
              ))}
            </ul>
          </div>
        )}
        <Modal open={!!strokeWord} onClose={() => setStrokeWord(null)} title={`Nét viết: ${strokeWord?.hanzi ?? ''}`} wide>
          {strokeWord && <HanziStroke text={strokeWord.hanzi} size={strokeWord.hanzi.length > 2 ? 110 : 150} />}
        </Modal>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-ghost -ml-2 px-2" onClick={onExit} title="Thoát lượt">
          <ArrowLeft size={18} />
        </button>
        <h1 className="text-xl font-semibold">{title}</h1>
        <span className="text-sm text-slate-500">
          {doneCount}/{items.length} · đúng {firstTryCorrect}
        </span>
        <label className="ml-auto flex cursor-pointer items-center gap-2 text-sm text-slate-600">
          <input
            type="checkbox"
            className="h-4 w-4 accent-red-600"
            checked={settings.requireTones}
            onChange={(e) => update({ requireTones: e.target.checked })}
            tabIndex={-1}
          />
          Bắt buộc đúng thanh điệu
        </label>
      </div>
      {mode === 'listen' && <VoiceWarning />}
      <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full bg-red-500 transition-all" style={{ width: `${(doneCount / items.length) * 100}%` }} />
      </div>

      <div className="card overflow-hidden">
        <div className="hidden grid-cols-[1.3fr_1fr_1fr] gap-4 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold tracking-wide text-slate-500 uppercase sm:grid">
          <div>{PROMPT_LABEL[mode]}</div>
          <div>Pinyin (bạn gõ)</div>
          <div>{ANSWER_LABEL[mode]}</div>
        </div>
        <ul className="divide-y divide-slate-100">
          {items.map((it, idx) => {
            const done = resolved(it.status)
            return (
              <li
                key={`${round}-${it.word.id}`}
                className={`grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 px-4 py-3 sm:grid-cols-[1.3fr_1fr_1fr] sm:gap-4 ${
                  done ? 'bg-slate-50/50' : ''
                }`}
              >
                <div className="col-span-2 flex items-center gap-2 text-base text-slate-800 sm:col-span-1">
                  <span className="text-xs text-slate-400">{idx + 1}.</span>
                  {mode === 'meaning' && it.word.meaning_vi}
                  {mode === 'hanzi' &&
                    (done ? (
                      <button type="button" tabIndex={-1} onClick={() => setStrokeWord(it.word)} title="Bấm để xem nét viết" className="hover:opacity-70">
                        <HanziText hanzi={it.word.hanzi} pinyin={it.word.pinyin} className="text-4xl" />
                      </button>
                    ) : (
                      <span className="font-han text-4xl">{it.word.hanzi}</span>
                    ))}
                  {mode === 'listen' && (
                    <>
                      <button
                        type="button"
                        tabIndex={-1}
                        className="btn-secondary px-3 py-1.5"
                        onClick={() => {
                          speak(it.word.hanzi, settings.speechRate)
                          inputs.current[idx]?.focus()
                        }}
                        title="Nghe lại (Shift+Enter)"
                      >
                        <Volume2 size={16} /> Nghe
                      </button>
                      {done && <span className="text-sm text-slate-600">{it.word.meaning_vi}</span>}
                    </>
                  )}
                </div>
                <div>
                <div className={`flex items-center gap-1 ${shake === idx ? 'animate-[shake_0.35s]' : ''}`}>
                  <div className="relative flex-1">
                    <input
                      ref={(el) => {
                        inputs.current[idx] = el
                      }}
                      className={`input pr-8 font-medium ${rowColor(it.status)}`}
                      value={it.input}
                      readOnly={done}
                      placeholder={done ? '' : 'gõ pinyin, Enter'}
                      onChange={(e) => setItem(idx, { input: e.target.value, status: it.status === 'wrong' ? 'pending' : it.status })}
                      onKeyDown={(e) => onKeyDown(idx, e)}
                      onFocus={() => {
                        // Chế độ nghe: tự phát âm khi tới dòng chưa làm
                        if (mode === 'listen' && !resolved(items[idx].status)) speak(it.word.hanzi, settings.speechRate)
                      }}
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      enterKeyHint="next"
                      aria-label={mode === 'meaning' ? `Pinyin cho "${it.word.meaning_vi}"` : `Pinyin cho từ số ${idx + 1}`}
                    />
                    <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2">
                      {it.status === 'correct' && <Check size={18} className="text-emerald-600" />}
                      {it.status === 'wrong' && <X size={18} className="text-red-600" />}
                      {it.status === 'revealed' && <Eye size={16} className="text-amber-600" />}
                    </span>
                  </div>
                  {!done && (
                    <button
                      type="button"
                      tabIndex={-1}
                      className="btn-ghost shrink-0 px-2 text-xs"
                      onClick={() => reveal(idx)}
                      title="Xem đáp án (Ctrl+Enter) – tính là sai"
                    >
                      <Eye size={16} />
                      <span className="hidden lg:inline">Xem đáp án</span>
                    </button>
                  )}
                </div>
                {it.toneIssue && (it.status === 'wrong' || it.status === 'correct') && (
                  <ToneFeedback issues={it.toneIssue} kind={it.toneIssueKind!} />
                )}
                </div>
                <div className="flex min-h-[3.5rem] items-center gap-2 sm:min-h-[4rem]">
                  {done ? (
                    <>
                      {mode !== 'hanzi' && (
                        <button
                          type="button"
                          tabIndex={-1}
                          className="text-5xl leading-none text-slate-900 hover:opacity-70 sm:text-6xl"
                          onClick={() => setStrokeWord(it.word)}
                          title="Bấm để xem nét viết"
                        >
                          <HanziText hanzi={it.word.hanzi} pinyin={it.word.pinyin} />
                        </button>
                      )}
                      <div className="flex flex-col">
                        <PinyinText text={it.word.pinyin} className={mode === 'hanzi' ? 'text-lg font-medium' : 'font-medium'} />
                        {mode === 'hanzi' && <span className="text-sm text-slate-600">{it.word.meaning_vi}</span>}
                        <SpeakButton text={it.word.hanzi} className="-ml-2 self-start p-1" size={16} />
                      </div>
                    </>
                  ) : (
                    <span className="font-han w-14 text-center text-4xl text-slate-200 select-none sm:w-auto">？</span>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      </div>
      <p className="hidden text-center text-xs text-slate-400 sm:block">
        Enter: kiểm tra / sang dòng tiếp · Ctrl+Enter: xem đáp án · Shift+Enter: nghe · ↑ ↓: di chuyển · Alt+V: nét viết
      </p>

      <Modal open={!!strokeWord} onClose={() => setStrokeWord(null)} title={`Nét viết: ${strokeWord?.hanzi ?? ''}`} wide>
        {strokeWord && (
          <div className="space-y-3 text-center">
            <div>
              <PinyinText text={strokeWord.pinyin} className="text-xl font-medium" />
              <span className="ml-2 text-slate-600">{strokeWord.meaning_vi}</span>
            </div>
            <HanziStroke text={strokeWord.hanzi} size={strokeWord.hanzi.length > 2 ? 110 : 150} />
          </div>
        )}
      </Modal>
    </div>
  )
}

/** Dòng phản hồi về thanh điệu dưới ô nhập. */
function ToneFeedback({ issues, kind }: { issues: { expected: Syllable; got: Syllable }[]; kind: 'error' | 'note' }) {
  const name = (x: Syllable) => x.base.replace(/v/g, 'ü')
  if (kind === 'note') {
    return (
      <p className="mt-1 text-xs text-amber-600">
        Đúng – lưu ý thanh điệu:{' '}
        {issues.map((w, k) => (
          <span key={k}>
            {k > 0 && ', '}
            <b>{w.expected.text}</b> ({TONE_NAMES[w.expected.tone]})
          </span>
        ))}
      </p>
    )
  }
  // Gõ thiếu hẳn thanh điệu (vd "nihao")
  if (issues.length > 1 && issues.every((w) => w.got.tone === 5)) {
    return <p className="mt-1 text-xs text-red-600">Đúng âm nhưng thiếu thanh điệu – gõ thêm số (vd ni3hao3) hoặc dấu.</p>
  }
  return (
    <p className="mt-1 text-xs text-red-600">
      Đúng âm, sai thanh điệu
      {issues.length > 0 && ' ở: '}
      {issues.map((w, k) => (
        <span key={k}>
          {k > 0 && ', '}
          <b>{name(w.got)}</b> (bạn gõ {TONE_NAMES[w.got.tone]})
        </span>
      ))}
    </p>
  )
}
