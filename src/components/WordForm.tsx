import { useState, type FormEvent } from 'react'
import { generatePinyin, normalizeStoredPinyin, findPolyphonic, containsHan } from '../lib/pinyin'
import type { Word, WordContent } from '../storage/types'
import { useWords } from '../contexts/WordsContext'
import { splitLatinTail } from '../lib/ime'
import HanziInput from './HanziInput'

/** Form thêm/sửa 1 từ. Gõ chữ Hán sẽ tự điền pinyin (nếu chưa sửa tay). */
export default function WordForm({
  initial,
  onSave,
  onCancel,
  existing,
}: {
  initial?: Word
  onSave: (w: WordContent) => void
  onCancel: () => void
  existing: Word[]
}) {
  const { lessons } = useWords()
  const [hanzi, setHanzi] = useState(initial?.hanzi ?? '')
  const [pinyin, setPinyin] = useState(initial?.pinyin ?? '')
  const [meaning, setMeaning] = useState(initial?.meaning_vi ?? '')
  const [lesson, setLesson] = useState(initial?.lesson ?? '')
  const [pinyinTouched, setPinyinTouched] = useState(!!initial)
  const [error, setError] = useState<string | null>(null)

  // Phần chữ Hán thật (bỏ phần pinyin đang gõ dở trong bộ gõ)
  const hanziOnly = splitLatinTail(hanzi).head
  const poly = !pinyinTouched && hanziOnly ? findPolyphonic(hanziOnly) : []
  const duplicate = existing.find((w) => w.hanzi === hanzi.trim() && w.id !== initial?.id)

  const onHanzi = (v: string) => {
    setHanzi(v)
    if (!pinyinTouched) setPinyin(generatePinyin(splitLatinTail(v).head))
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (splitLatinTail(hanzi).tail) return setError('Ô Hán tự còn phần pinyin chưa chọn chữ – hãy chọn trong danh sách gợi ý.')
    if (!containsHan(hanzi)) return setError('Vui lòng nhập chữ Hán.')
    const p = normalizeStoredPinyin(pinyin)
    if (!p) return setError('Vui lòng nhập pinyin.')
    if (!meaning.trim()) return setError('Vui lòng nhập nghĩa tiếng Việt.')
    onSave({ hanzi: hanzi.trim(), pinyin: p, meaning_vi: meaning.trim(), lesson: lesson.trim() || null })
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <label className="label" htmlFor="f-hanzi">Hán tự</label>
        <HanziInput id="f-hanzi" className="!text-2xl" value={hanzi} onChange={onHanzi} autoFocus showHint />
        {duplicate && <p className="mt-1 text-xs text-amber-600">Từ này đã có trong danh sách ({duplicate.meaning_vi}).</p>}
      </div>
      <div>
        <label className="label" htmlFor="f-pinyin">Pinyin <span className="font-normal text-slate-400">(có thể gõ ni3 hao3)</span></label>
        <input
          id="f-pinyin"
          className={`input ${poly.length ? 'bg-yellow-50 border-yellow-300' : ''}`}
          value={pinyin}
          onChange={(e) => {
            const v = e.target.value
            setPinyinTouched(v.trim() !== '')
            setPinyin(v.trim() === '' ? '' : v)
          }}
          onBlur={() => setPinyin((p) => normalizeStoredPinyin(p) || generatePinyin(hanziOnly))}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
        />
        {poly.length > 0 && (
          <p className="mt-1 text-xs text-yellow-700">
            Pinyin tự sinh – kiểm tra chữ đa âm: {poly.map((p) => `${p.char} (${p.readings.join(', ')})`).join('; ')}
          </p>
        )}
      </div>
      <div>
        <label className="label" htmlFor="f-meaning">Nghĩa tiếng Việt</label>
        <input id="f-meaning" className="input" value={meaning} onChange={(e) => setMeaning(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="f-lesson">Bài học</label>
        <input id="f-lesson" className="input" list="lesson-list" value={lesson} onChange={(e) => setLesson(e.target.value)} placeholder="vd: Bài 1" />
        <datalist id="lesson-list">
          {lessons.map((l) => (
            <option key={l} value={l} />
          ))}
        </datalist>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" className="btn-secondary" onClick={onCancel}>Huỷ</button>
        <button className="btn-primary">{initial ? 'Lưu thay đổi' : 'Thêm từ'}</button>
      </div>
    </form>
  )
}
