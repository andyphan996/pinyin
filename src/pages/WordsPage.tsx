import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react'
import { useWords } from '../contexts/WordsContext'
import LessonSelect from '../components/LessonSelect'
import Modal from '../components/Modal'
import WordForm from '../components/WordForm'
import SpeakButton from '../components/SpeakButton'
import { ALL_LESSONS, exportWordsXlsx, filterByLesson } from '../lib/words'
import { stripTones } from '../lib/pinyin'
import type { Word } from '../storage/types'
import { HanziText, PinyinText } from '../components/PinyinText'

const fold = (s: string) => stripTones(s.toLowerCase()).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/\s+/g, '')

export default function WordsPage() {
  const { words, repo } = useWords()
  const [lesson, setLesson] = useState(ALL_LESSONS)
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<Word | 'new' | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())

  const list = useMemo(() => {
    const base = filterByLesson(words, lesson)
    const query = fold(q)
    const filtered = query
      ? base.filter((w) => w.hanzi.includes(q.trim()) || fold(w.pinyin).includes(query) || fold(w.meaning_vi).includes(query))
      : base
    return [...filtered].reverse()
  }, [words, lesson, q])

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  const remove = (ids: string[]) => {
    if (!confirm(ids.length === 1 ? 'Xoá từ này?' : `Xoá ${ids.length} từ đã chọn?`)) return
    repo.deleteWords(ids)
    setSelected(new Set())
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-semibold">Từ vựng <span className="text-base font-normal text-slate-400">({words.length})</span></h1>
        <button type="button" className="btn-primary" onClick={() => setEditing('new')}>
          <Plus size={16} /> Thêm từ
        </button>
        <Link to="/nhap" className="btn-secondary">
          <Upload size={16} /> Nhập file
        </Link>
        <button type="button" className="btn-secondary" onClick={() => exportWordsXlsx(words)} disabled={!words.length}>
          <Download size={16} /> Xuất .xlsx
        </button>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
          <input className="input pl-9" placeholder="Tìm chữ Hán, pinyin hoặc nghĩa…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <LessonSelect value={lesson} onChange={setLesson} className="sm:w-56" />
      </div>

      {selected.size > 0 && (
        <div className="flex items-center gap-3 rounded-lg bg-slate-100 px-4 py-2 text-sm">
          Đã chọn {selected.size} từ
          <button type="button" className="btn-danger ml-auto py-1" onClick={() => remove([...selected])}>
            <Trash2 size={14} /> Xoá
          </button>
          <button type="button" className="btn-ghost py-1" onClick={() => setSelected(new Set())}>Bỏ chọn</button>
        </div>
      )}

      <div className="card overflow-hidden">
        {list.length === 0 ? (
          <p className="p-8 text-center text-slate-500">{words.length ? 'Không tìm thấy từ nào.' : 'Chưa có từ vựng. Hãy thêm từ hoặc nhập từ file.'}</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500 uppercase">
              <tr>
                <th className="w-10 px-3 py-2">
                  <input
                    type="checkbox"
                    className="accent-red-600"
                    aria-label="Chọn tất cả"
                    checked={list.length > 0 && list.every((w) => selected.has(w.id))}
                    onChange={(e) => setSelected(e.target.checked ? new Set(list.map((w) => w.id)) : new Set())}
                  />
                </th>
                <th className="px-3 py-2">Hán tự</th>
                <th className="px-3 py-2">Pinyin</th>
                <th className="hidden px-3 py-2 sm:table-cell">Nghĩa</th>
                <th className="hidden px-3 py-2 md:table-cell">Bài</th>
                <th className="hidden px-3 py-2 text-center md:table-cell">Đ / S</th>
                <th className="w-24 px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((w) => (
                <tr key={w.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2">
                    <input type="checkbox" className="accent-red-600" checked={selected.has(w.id)} onChange={() => toggle(w.id)} aria-label={`Chọn ${w.hanzi}`} />
                  </td>
                  <td className="px-3 py-2">
                    <HanziText className="text-2xl" hanzi={w.hanzi} pinyin={w.pinyin} />
                  </td>
                  <td className="px-3 py-2">
                    <PinyinText text={w.pinyin} />
                    <div className="text-slate-500 sm:hidden">{w.meaning_vi}</div>
                  </td>
                  <td className="hidden px-3 py-2 text-slate-700 sm:table-cell">{w.meaning_vi}</td>
                  <td className="hidden px-3 py-2 text-slate-500 md:table-cell">{w.lesson}</td>
                  <td className="hidden px-3 py-2 text-center whitespace-nowrap md:table-cell">
                    <span className="text-emerald-600">{w.correct_count}</span> / <span className="text-red-600">{w.wrong_count}</span>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end">
                      <SpeakButton text={w.hanzi} className="p-1.5" size={16} />
                      <button type="button" className="btn-ghost p-1.5" onClick={() => setEditing(w)} aria-label="Sửa">
                        <Pencil size={16} />
                      </button>
                      <button type="button" className="btn-ghost p-1.5 text-red-500" onClick={() => remove([w.id])} aria-label="Xoá">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'Thêm từ mới' : 'Sửa từ'}>
        {editing !== null && (
          <WordForm
            key={editing === 'new' ? 'new' : editing.id}
            initial={editing === 'new' ? undefined : editing}
            existing={words}
            onCancel={() => setEditing(null)}
            onSave={(content) => {
              if (editing === 'new') repo.addWords([content])
              else repo.updateWord(editing.id, content)
              setEditing(null)
            }}
          />
        )}
      </Modal>
    </div>
  )
}
