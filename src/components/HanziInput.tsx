import { useEffect, useId, useMemo, useState, type InputHTMLAttributes, type KeyboardEvent } from 'react'
import { loadImeDict, remainingTail, splitLatinTail, suggest, type ImeDict } from '../lib/ime'
import { numberToToneMarks } from '../lib/pinyin'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value: string
  onChange: (v: string) => void
  /** hiện dòng hướng dẫn nhỏ bên dưới */
  showHint?: boolean
}

/**
 * Ô nhập chữ Hán có bộ gõ pinyin tích hợp: gõ "nihao" (hoặc "ni3hao3") rồi chọn 你好.
 * Dùng được cả khi máy đã có bộ gõ tiếng Trung (khi đó ô hoạt động bình thường).
 */
export default function HanziInput({ value, onChange, showHint = false, className = '', onKeyDown, ...rest }: Props) {
  const [dict, setDict] = useState<ImeDict | null>(null)
  const [loading, setLoading] = useState(false)
  const [active, setActive] = useState(0)
  const [focused, setFocused] = useState(false)
  const listId = useId()

  const { head, tail } = splitLatinTail(value)

  useEffect(() => {
    if (!tail || dict || loading) return
    setLoading(true)
    loadImeDict()
      .then(setDict)
      .finally(() => setLoading(false))
  }, [tail, dict, loading])

  const sug = useMemo(() => (dict && tail ? suggest(dict, tail) : { candidates: [] }), [dict, tail])
  useEffect(() => setActive(0), [tail])

  const open = focused && !!tail
  const pick = (i: number) => {
    const c = sug.candidates[i]
    if (!c) return
    onChange(head + c.word + remainingTail(tail, c.consumed))
  }

  const handleKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (open && sug.candidates.length) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setActive((a) => (a + 1) % sug.candidates.length)
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setActive((a) => (a - 1 + sug.candidates.length) % sug.candidates.length)
        return
      }
      if (e.key === 'Enter' || (e.key === ' ' && !e.nativeEvent.isComposing)) {
        e.preventDefault()
        pick(active)
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        onChange(head)
        return
      }
    }
    onKeyDown?.(e)
  }

  return (
    <div className="relative">
      <input
        {...rest}
        className={`input font-han ${className}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKey}
        onFocus={(e) => {
          setFocused(true)
          rest.onFocus?.(e)
        }}
        onBlur={(e) => {
          setFocused(false)
          rest.onBlur?.(e)
        }}
        lang="zh-CN"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
      />
      {open && (
        <div
          id={listId}
          role="listbox"
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg"
          // giữ focus ở ô nhập khi bấm chọn
          onMouseDown={(e) => e.preventDefault()}
        >
          {loading || !dict ? (
            <div className="px-3 py-2 text-sm text-slate-500">Đang tải từ điển…</div>
          ) : sug.candidates.length === 0 ? (
            <div className="px-3 py-2 text-sm text-slate-500">Không tìm thấy chữ Hán cho “{tail}”</div>
          ) : (
            sug.candidates.map((c, i) => (
              <button
                key={c.word + c.pinyin}
                type="button"
                role="option"
                aria-selected={i === active}
                tabIndex={-1}
                onClick={() => pick(i)}
                onMouseEnter={() => setActive(i)}
                className={`flex w-full items-baseline gap-3 rounded-lg px-3 py-1.5 text-left ${i === active ? 'bg-red-50' : 'hover:bg-slate-50'}`}
              >
                <span className="w-4 text-xs text-slate-400">{i + 1}</span>
                <span className="font-han text-xl text-slate-900">{c.word}</span>
                <span className="text-sm text-slate-500">{numberToToneMarks(c.pinyin.replace(/v/g, 'ü'))}</span>
              </button>
            ))
          )}
          <div className="border-t border-slate-100 px-3 pt-1.5 pb-1 text-[11px] text-slate-400">
            Space/Enter: chọn · ↑↓: đổi gợi ý · Esc: xoá phần đang gõ
          </div>
        </div>
      )}
      {showHint && !open && (
        <p className="mt-1 text-xs text-slate-400">
          Không có bộ gõ tiếng Trung? Gõ pinyin ngay tại đây (vd <b>nihao</b> hoặc <b>ni3hao3</b>) rồi chọn chữ.
        </p>
      )}
    </div>
  )
}
