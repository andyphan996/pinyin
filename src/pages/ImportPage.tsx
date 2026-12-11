import { useMemo, useRef, useState, type DragEvent } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Link2, Loader2, Trash2, Download, RotateCcw } from 'lucide-react'
import { useWords } from '../contexts/WordsContext'
import {
  detectColumns,
  downloadTemplate,
  FIELD_LABELS,
  finalizeDraft,
  parseWorkbook,
  rowsToDrafts,
  type ColumnMapping,
  type DraftRow,
  type FieldKey,
  type SheetData,
} from '../lib/importer'
import { fetchSheetCsv, parseSheetUrl, SheetAccessError, tryFetchWorkbook } from '../lib/googleSheets'
import { dupKey } from '../lib/words'
import type { WordContent } from '../storage/types'

type DupAction = 'skip' | 'overwrite'
type Source = { kind: 'file'; name: string } | { kind: 'gsheet'; id: string; canListSheets: boolean }

const colName = (i: number) => {
  let s = ''
  let n = i + 1
  while (n > 0) {
    const m = (n - 1) % 26
    s = String.fromCharCode(65 + m) + s
    n = Math.floor((n - 1) / 26)
  }
  return s
}

const PAGE = 100

export default function ImportPage() {
  const { words, repo } = useWords()
  const [source, setSource] = useState<Source | null>(null)
  const [sheets, setSheets] = useState<SheetData[]>([])
  const [sheetIdx, setSheetIdx] = useState(0)
  const [mapping, setMapping] = useState<ColumnMapping>({ hanzi: null, pinyin: null, meaning: null, lesson: null })
  const [hasHeader, setHasHeader] = useState(true)
  const [autoComplete, setAutoComplete] = useState(true)
  const [drafts, setDrafts] = useState<DraftRow[]>([])
  const [dupActions, setDupActions] = useState<Record<string, DupAction>>({})
  const [defaultLesson, setDefaultLesson] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [url, setUrl] = useState('')
  const [otherSheet, setOtherSheet] = useState('')
  const [dragOver, setDragOver] = useState(false)
  const [onlyIssues, setOnlyIssues] = useState(false)
  const [shown, setShown] = useState(PAGE)
  const [saved, setSaved] = useState<{ added: number; updated: number; skipped: number } | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  // ----- Tải dữ liệu -----
  const loadSheet = (list: SheetData[], idx: number) => {
    const rows = list[idx]?.rows ?? []
    const det = detectColumns(rows)
    setSheetIdx(idx)
    setMapping(det.mapping)
    setHasHeader(det.hasHeader)
    setAutoComplete(det.complete)
    applyDrafts(rowsToDrafts(rows, det.mapping, det.hasHeader))
  }

  const applyDrafts = (d: DraftRow[]) => {
    setDrafts(d)
    setDupActions({})
    setShown(PAGE)
    setSaved(null)
  }

  const handleFile = async (file: File) => {
    setError(null)
    setLoading(true)
    try {
      const isCsv = /\.csv$/i.test(file.name) || file.type === 'text/csv'
      if (!isCsv && !/\.(xlsx|xls|ods)$/i.test(file.name)) throw new Error('Chỉ hỗ trợ file .xlsx, .xls, .ods hoặc .csv')
      const list = isCsv ? parseWorkbook(await file.text(), true) : parseWorkbook(await file.arrayBuffer())
      if (!list.length || list.every((s) => !s.rows.length)) throw new Error('File không có dữ liệu.')
      setSheets(list)
      setSource({ kind: 'file', name: file.name })
      loadSheet(list, Math.max(0, list.findIndex((s) => s.rows.length > 0)))
    } catch (e) {
      setError(e instanceof Error ? `Không đọc được file: ${e.message}` : 'Không đọc được file.')
    } finally {
      setLoading(false)
    }
  }

  const handleGoogleSheet = async () => {
    setError(null)
    const info = parseSheetUrl(url)
    if (!info) {
      setError('Link không hợp lệ. Link Google Sheets có dạng https://docs.google.com/spreadsheets/d/…/edit')
      return
    }
    setLoading(true)
    try {
      const [csv, wb] = await Promise.allSettled([fetchSheetCsv(info.id, { gid: info.gid }), tryFetchWorkbook(info.id)])
      const workbook = wb.status === 'fulfilled' ? wb.value : null
      if (workbook && workbook.length) {
        setSheets(workbook)
        setSource({ kind: 'gsheet', id: info.id, canListSheets: true })
        loadSheet(workbook, 0)
      } else if (csv.status === 'fulfilled') {
        const list = [{ name: 'Sheet trong link', rows: csv.value }]
        setSheets(list)
        setSource({ kind: 'gsheet', id: info.id, canListSheets: false })
        loadSheet(list, 0)
      } else {
        throw csv.reason
      }
    } catch (e) {
      setError(e instanceof SheetAccessError || e instanceof Error ? e.message : 'Không tải được Google Sheets.')
    } finally {
      setLoading(false)
    }
  }

  const loadOtherSheet = async () => {
    if (source?.kind !== 'gsheet' || !otherSheet.trim()) return
    setError(null)
    setLoading(true)
    try {
      const rows = await fetchSheetCsv(source.id, { sheet: otherSheet.trim() })
      const name = otherSheet.trim()
      const list = [...sheets.filter((s) => s.name !== name), { name, rows }]
      setSheets(list)
      loadSheet(list, list.length - 1)
      setOtherSheet('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được sheet.')
    } finally {
      setLoading(false)
    }
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    const f = e.dataTransfer.files?.[0]
    if (f) void handleFile(f)
  }

  const changeMapping = (field: FieldKey, col: number | null) => {
    const m = { ...mapping }
    // Mỗi cột chỉ gán cho 1 trường
    if (col !== null) (Object.keys(m) as FieldKey[]).forEach((k) => m[k] === col && (m[k] = null))
    m[field] = col
    setMapping(m)
    applyDrafts(rowsToDrafts(sheets[sheetIdx].rows, m, hasHeader))
  }

  const changeHeader = (v: boolean) => {
    setHasHeader(v)
    applyDrafts(rowsToDrafts(sheets[sheetIdx].rows, mapping, v))
  }

  const reset = () => {
    setSource(null)
    setSheets([])
    setDrafts([])
    setError(null)
    setSaved(null)
  }

  // ----- Phân tích trùng lặp -----
  const existingByKey = useMemo(() => {
    const m = new Map<string, (typeof words)[number]>()
    for (const w of words) m.set(dupKey(w.hanzi), w)
    return m
  }, [words])

  const analysis = useMemo(() => {
    const seen = new Set<string>()
    return drafts.map((d) => {
      const k = dupKey(d.hanzi)
      const inFile = !!k && seen.has(k)
      if (k) seen.add(k)
      return { existing: k ? existingByKey.get(k) : undefined, inFile }
    })
  }, [drafts, existingByKey])

  const stats = useMemo(() => {
    let errors = 0, dups = 0, poly = 0, inFile = 0
    drafts.forEach((d, i) => {
      if (d.errors.length) errors++
      else if (analysis[i].inFile) inFile++
      else if (analysis[i].existing) dups++
      if (d.polyphonic.length) poly++
    })
    return { errors, dups, poly, inFile, total: drafts.length }
  }, [drafts, analysis])

  const updateDraft = (key: string, field: 'hanzi' | 'pinyin' | 'meaning' | 'lesson', value: string) => {
    setDrafts((prev) =>
      prev.map((d) => {
        if (d.key !== key) return d
        if (field === 'hanzi') return finalizeDraft({ ...d, hanzi: value }, { regeneratePinyin: d.pinyinAuto || !d.pinyin })
        if (field === 'pinyin') return finalizeDraft({ ...d, pinyin: value, pinyinAuto: false, pinyinConverted: false })
        return finalizeDraft({ ...d, [field]: value })
      }),
    )
  }

  const removeDraft = (key: string) => setDrafts((prev) => prev.filter((d) => d.key !== key))

  const setAllDup = (a: DupAction) => {
    const next: Record<string, DupAction> = {}
    drafts.forEach((d, i) => {
      if (analysis[i].existing && !analysis[i].inFile) next[d.key] = a
    })
    setDupActions(next)
  }

  const save = () => {
    const toAdd: WordContent[] = []
    const toUpdate: { id: string; changes: WordContent }[] = []
    let skipped = 0
    drafts.forEach((d, i) => {
      const a = analysis[i]
      if (d.errors.length || a.inFile) return void skipped++
      const content: WordContent = {
        hanzi: d.hanzi,
        pinyin: d.pinyin,
        meaning_vi: d.meaning,
        lesson: d.lesson || defaultLesson.trim() || null,
      }
      if (a.existing) {
        if ((dupActions[d.key] ?? 'skip') === 'overwrite') toUpdate.push({ id: a.existing.id, changes: content })
        else skipped++
      } else toAdd.push(content)
    })
    if (toAdd.length) repo.addWords(toAdd)
    if (toUpdate.length) repo.updateWords(toUpdate)
    setSaved({ added: toAdd.length, updated: toUpdate.length, skipped })
    setDrafts([])
  }

  const willSave = drafts.filter((d, i) => !d.errors.length && !analysis[i].inFile && (!analysis[i].existing || dupActions[d.key] === 'overwrite')).length

  const currentRows = sheets[sheetIdx]?.rows ?? []
  const width = Math.max(0, ...currentRows.slice(0, 50).map((r) => r.length))
  const headerRow = currentRows[0] ?? []

  const visible = drafts
    .map((d, i) => ({ d, a: analysis[i] }))
    .filter(({ d, a }) => !onlyIssues || d.errors.length || a.existing || a.inFile || d.polyphonic.length || d.pinyinConverted)

  // ----- Giao diện -----
  if (saved) {
    return (
      <div className="card mx-auto max-w-lg space-y-4 p-8 text-center">
        <CheckCircle2 className="mx-auto text-emerald-500" size={48} />
        <h1 className="text-xl font-semibold">Đã lưu từ vựng</h1>
        <p className="text-slate-600">
          Thêm mới <b>{saved.added}</b> từ · Ghi đè <b>{saved.updated}</b> từ · Bỏ qua <b>{saved.skipped}</b> dòng
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Link to="/luyen-tap" className="btn-primary">Luyện tập ngay</Link>
          <Link to="/tu-vung" className="btn-secondary">Xem danh sách</Link>
          <button type="button" className="btn-secondary" onClick={reset}>Nhập file khác</button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-semibold">Nhập từ vựng</h1>
        <button type="button" className="btn-secondary" onClick={downloadTemplate}>
          <Download size={16} /> Tải file mẫu
        </button>
        {source && (
          <button type="button" className="btn-ghost" onClick={reset}>
            <RotateCcw size={16} /> Chọn nguồn khác
          </button>
        )}
      </div>

      {!source && (
        <div className="grid gap-4 md:grid-cols-2">
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setDragOver(true)
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            onClick={() => fileInput.current?.click()}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && fileInput.current?.click()}
            role="button"
            tabIndex={0}
            className={`card flex cursor-pointer flex-col items-center justify-center gap-3 border-2 border-dashed p-10 text-center transition ${
              dragOver ? 'border-red-400 bg-red-50' : 'border-slate-300 hover:border-red-300 hover:bg-slate-50'
            }`}
          >
            <FileSpreadsheet size={40} className="text-red-500" />
            <div>
              <p className="font-medium">Kéo thả file .xlsx hoặc .csv vào đây</p>
              <p className="text-sm text-slate-500">hoặc bấm để chọn file</p>
            </div>
            <input
              ref={fileInput}
              type="file"
              accept=".xlsx,.xls,.ods,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void handleFile(f)
                e.target.value = ''
              }}
            />
          </div>

          <form
            className="card flex flex-col gap-3 p-6"
            onSubmit={(e) => {
              e.preventDefault()
              void handleGoogleSheet()
            }}
          >
            <div className="flex items-center gap-2 font-medium">
              <Link2 size={18} className="text-emerald-600" /> Dán link Google Sheets
            </div>
            <input
              className="input"
              placeholder="https://docs.google.com/spreadsheets/d/…"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              inputMode="url"
            />
            <button className="btn-primary" disabled={!url.trim() || loading}>
              {loading ? <Loader2 size={16} className="animate-spin" /> : null} Tải dữ liệu
            </button>
            <p className="text-xs text-slate-500">
              Bảng tính cần được chia sẻ ở chế độ <b>“Bất kỳ ai có đường liên kết đều xem được”</b>.
            </p>
          </form>
        </div>
      )}

      {loading && !source && <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 size={16} className="animate-spin" /> Đang đọc dữ liệu…</p>}

      {error && (
        <div className="flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <AlertTriangle size={20} className="shrink-0" />
          <div className="space-y-2">
            <p>{error}</p>
          </div>
        </div>
      )}

      {!source && (
        <div className="card p-5 text-sm text-slate-600">
          <h2 className="mb-2 font-semibold text-slate-800">Định dạng file</h2>
          <p>
            Dòng đầu là tiêu đề, ví dụ: <b>Hán tự | Pinyin | Nghĩa tiếng Việt | Bài học</b>. Tên cột có thể viết khác (chữ Hán, phiên âm,
            nghĩa, bài…) – ứng dụng sẽ tự nhận diện, nếu không được bạn chọn tay.
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Thiếu pinyin → tự sinh (các chữ đa âm sẽ được tô vàng để bạn kiểm tra).</li>
            <li>Pinyin kiểu số (ni3 hao3) → tự chuyển sang dạng có dấu (nǐ hǎo).</li>
            <li>Từ đã có trong danh sách → bạn chọn bỏ qua hoặc ghi đè.</li>
          </ul>
        </div>
      )}

      {source && (
        <>
          <section className="card space-y-4 p-5">
            <div className="flex flex-wrap items-end gap-4">
              <div className="text-sm text-slate-600">
                Nguồn: <b>{source.kind === 'file' ? source.name : 'Google Sheets'}</b>
              </div>
              {sheets.length > 1 && (
                <div>
                  <label className="label">Sheet</label>
                  <select className="input w-auto" value={sheetIdx} onChange={(e) => loadSheet(sheets, Number(e.target.value))}>
                    {sheets.map((s, i) => (
                      <option key={s.name} value={i}>
                        {s.name} ({Math.max(0, s.rows.length - 1)} dòng)
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {source.kind === 'gsheet' && !source.canListSheets && (
                <form
                  className="flex items-end gap-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void loadOtherSheet()
                  }}
                >
                  <div>
                    <label className="label">Tải sheet khác (gõ đúng tên tab)</label>
                    <input className="input w-48" value={otherSheet} onChange={(e) => setOtherSheet(e.target.value)} placeholder="vd: Bài 2" />
                  </div>
                  <button className="btn-secondary" disabled={!otherSheet.trim() || loading}>
                    {loading && <Loader2 size={16} className="animate-spin" />} Tải
                  </button>
                </form>
              )}
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input type="checkbox" className="accent-red-600" checked={hasHeader} onChange={(e) => changeHeader(e.target.checked)} />
                Dòng đầu là tiêu đề
              </label>
            </div>
            {source.kind === 'gsheet' && !source.canListSheets && (
              <p className="text-xs text-slate-500">
                Google không cho đọc danh sách sheet trực tiếp, nên đang dùng sheet trong link (theo <code>gid</code>, hoặc sheet đầu tiên). Muốn
                lấy sheet khác: mở đúng tab đó rồi copy lại link, hoặc gõ tên tab ở ô bên trên. Lưu ý: nếu gõ sai tên, Google sẽ trả về sheet
                đầu tiên.
              </p>
            )}

            <div>
              <div className="mb-2 flex items-center gap-2 text-sm font-medium">
                Ghép cột
                {autoComplete ? (
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700">đã tự nhận diện</span>
                ) : (
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-700">chưa nhận ra đủ – hãy chọn cột</span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                {(Object.keys(FIELD_LABELS) as FieldKey[]).map((f) => (
                  <div key={f}>
                    <label className="label">
                      {FIELD_LABELS[f]} {(f === 'hanzi' || f === 'meaning') && <span className="text-red-500">*</span>}
                    </label>
                    <select
                      className={`input ${mapping[f] === null && (f === 'hanzi' || f === 'meaning') ? 'border-red-300 bg-red-50' : ''}`}
                      value={mapping[f] ?? ''}
                      onChange={(e) => changeMapping(f, e.target.value === '' ? null : Number(e.target.value))}
                    >
                      <option value="">— Không có —</option>
                      {Array.from({ length: width }, (_, c) => (
                        <option key={c} value={c}>
                          Cột {colName(c)}
                          {hasHeader && headerRow[c] ? `: ${headerRow[c]}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
                <div>
                  <label className="label">Bài mặc định</label>
                  <input
                    className="input"
                    value={defaultLesson}
                    onChange={(e) => setDefaultLesson(e.target.value)}
                    placeholder="cho dòng không ghi bài"
                  />
                </div>
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold">Xem trước: {stats.total} dòng</span>
              {stats.errors > 0 && <span className="rounded-full bg-red-100 px-2 py-0.5 text-red-700">{stats.errors} dòng lỗi</span>}
              {stats.dups > 0 && <span className="rounded-full bg-sky-100 px-2 py-0.5 text-sky-700">{stats.dups} từ đã có</span>}
              {stats.inFile > 0 && <span className="rounded-full bg-slate-200 px-2 py-0.5 text-slate-700">{stats.inFile} trùng trong file</span>}
              {stats.poly > 0 && <span className="rounded-full bg-yellow-100 px-2 py-0.5 text-yellow-800">{stats.poly} dòng có chữ đa âm</span>}
              <label className="ml-auto flex cursor-pointer items-center gap-2">
                <input type="checkbox" className="accent-red-600" checked={onlyIssues} onChange={(e) => setOnlyIssues(e.target.checked)} />
                Chỉ hiện dòng cần chú ý
              </label>
            </div>
            {stats.dups > 0 && (
              <div className="flex flex-wrap items-center gap-2 rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-800">
                Với các từ đã có:
                <button type="button" className="btn-secondary py-1" onClick={() => setAllDup('skip')}>Bỏ qua tất cả</button>
                <button type="button" className="btn-secondary py-1" onClick={() => setAllDup('overwrite')}>Ghi đè tất cả</button>
              </div>
            )}

            <div className="card overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead className="bg-slate-50 text-left text-xs text-slate-500 uppercase">
                  <tr>
                    <th className="w-12 px-2 py-2">Dòng</th>
                    <th className="px-2 py-2">Hán tự</th>
                    <th className="px-2 py-2">Pinyin</th>
                    <th className="px-2 py-2">Nghĩa tiếng Việt</th>
                    <th className="w-28 px-2 py-2">Bài</th>
                    <th className="w-44 px-2 py-2">Trạng thái</th>
                    <th className="w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visible.slice(0, shown).map(({ d, a }) => {
                    const hasError = d.errors.length > 0
                    const polyIdx = new Set(d.polyphonic.map((p) => p.index))
                    return (
                      <tr key={d.key} className={hasError ? 'bg-red-50' : a.inFile ? 'bg-slate-50 text-slate-400' : ''}>
                        <td className="px-2 py-1.5 text-xs text-slate-400">{d.sourceRow}</td>
                        <td className="px-2 py-1.5">
                          <input
                            className={`input font-han !text-lg ${!d.hanzi || hasError && d.errors.some((e) => e.includes('Hán')) ? 'border-red-300' : ''}`}
                            value={d.hanzi}
                            onChange={(e) => updateDraft(d.key, 'hanzi', e.target.value)}
                            lang="zh-CN"
                          />
                          {d.polyphonic.length > 0 && (
                            <div className="font-han mt-0.5 text-base" title="Chữ đa âm – pinyin tự sinh có thể sai">
                              {Array.from(d.hanzi).map((ch, i) => (
                                <span key={i} className={polyIdx.has(i) ? 'rounded bg-yellow-200 px-0.5' : ''}>
                                  {ch}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            className={`input ${d.polyphonic.length ? 'border-yellow-300 bg-yellow-50' : ''} ${!d.pinyin ? 'border-red-300' : ''}`}
                            value={d.pinyin}
                            onChange={(e) => updateDraft(d.key, 'pinyin', e.target.value)}
                            autoCapitalize="off"
                            spellCheck={false}
                          />
                          {d.polyphonic.length > 0 && (
                            <div className="mt-0.5 text-xs text-yellow-700">
                              {d.polyphonic.map((p) => `${p.char}: ${p.readings.join('/')}`).join(' · ')}
                            </div>
                          )}
                          {d.pinyinAuto && !d.polyphonic.length && <div className="mt-0.5 text-xs text-slate-400">tự sinh</div>}
                          {d.pinyinConverted && <div className="mt-0.5 text-xs text-slate-400">đã chuyển từ dạng số</div>}
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            className={`input ${!d.meaning ? 'border-red-300' : ''}`}
                            value={d.meaning}
                            onChange={(e) => updateDraft(d.key, 'meaning', e.target.value)}
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            className="input"
                            value={d.lesson}
                            placeholder={defaultLesson}
                            onChange={(e) => updateDraft(d.key, 'lesson', e.target.value)}
                          />
                        </td>
                        <td className="px-2 py-1.5 text-xs">
                          {hasError ? (
                            <span className="text-red-700">{d.errors.join('; ')}</span>
                          ) : a.inFile ? (
                            <span>Trùng với dòng trên – bỏ qua</span>
                          ) : a.existing ? (
                            <div className="space-y-1">
                              <div className="text-sky-700" title={`${a.existing.pinyin} – ${a.existing.meaning_vi}`}>
                                Đã có: {a.existing.meaning_vi}
                              </div>
                              <select
                                className="input py-1 text-xs"
                                value={dupActions[d.key] ?? 'skip'}
                                onChange={(e) => setDupActions((s) => ({ ...s, [d.key]: e.target.value as DupAction }))}
                              >
                                <option value="skip">Bỏ qua</option>
                                <option value="overwrite">Ghi đè</option>
                              </select>
                            </div>
                          ) : (
                            <span className="text-emerald-700">Mới</span>
                          )}
                        </td>
                        <td className="px-1">
                          <button type="button" className="btn-ghost p-1.5 text-slate-400 hover:text-red-600" onClick={() => removeDraft(d.key)} aria-label="Bỏ dòng này">
                            <Trash2 size={15} />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {visible.length > shown && (
                <div className="border-t border-slate-100 p-3 text-center">
                  <button type="button" className="btn-secondary" onClick={() => setShown((n) => n + PAGE)}>
                    Hiện thêm ({visible.length - shown} dòng)
                  </button>
                </div>
              )}
              {visible.length === 0 && <p className="p-6 text-center text-slate-500">Không có dòng nào.</p>}
            </div>

            <div className="sticky bottom-20 z-10 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur md:bottom-4">
              <span className="text-sm text-slate-600">
                Sẽ lưu <b>{willSave}</b> từ
                {stats.errors > 0 && <> · {stats.errors} dòng lỗi sẽ bị bỏ qua (hãy sửa nếu cần)</>}
              </span>
              <button type="button" className="btn-primary ml-auto" disabled={!willSave} onClick={save}>
                Lưu vào danh sách
              </button>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
