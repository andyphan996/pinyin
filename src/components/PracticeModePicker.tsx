import { Ear, Languages, Type } from 'lucide-react'
import { useSettings, type PracticeMode } from '../contexts/SettingsContext'

const MODES: { id: PracticeMode; label: string; desc: string; icon: typeof Ear }[] = [
  { id: 'meaning', label: 'Nghĩa → Pinyin', desc: 'Nhìn nghĩa tiếng Việt, gõ pinyin', icon: Languages },
  { id: 'hanzi', label: 'Chữ Hán → Pinyin', desc: 'Nhìn chữ Hán, gõ cách đọc', icon: Type },
  { id: 'listen', label: 'Nghe → Pinyin', desc: 'Chỉ nghe phát âm, gõ pinyin (chính tả)', icon: Ear },
]

export default function PracticeModePicker() {
  const { settings, update } = useSettings()
  return (
    <div>
      <label className="label">Kiểu luyện</label>
      <div className="grid gap-2 sm:grid-cols-3">
        {MODES.map(({ id, label, desc, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => update({ practiceMode: id })}
            aria-pressed={settings.practiceMode === id}
            className={`rounded-xl border p-3 text-left transition ${
              settings.practiceMode === id ? 'border-red-500 bg-red-50' : 'border-slate-200 hover:bg-slate-50'
            }`}
          >
            <div className={`flex items-center gap-1.5 text-sm font-semibold ${settings.practiceMode === id ? 'text-red-700' : 'text-slate-700'}`}>
              <Icon size={16} /> {label}
            </div>
            <div className="mt-0.5 text-xs text-slate-500">{desc}</div>
          </button>
        ))}
      </div>
    </div>
  )
}
