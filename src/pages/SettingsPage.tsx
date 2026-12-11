import { LogOut, RefreshCw, Download } from 'lucide-react'
import { useAuth, GUEST_ID } from '../contexts/AuthContext'
import { useSettings } from '../contexts/SettingsContext'
import { useWords } from '../contexts/WordsContext'
import { speak, speechSupported } from '../lib/speech'
import { loadCache, clearCache } from '../storage/localCache'
import { exportWordsXlsx } from '../lib/words'
import { ToneLegend } from '../components/PinyinText'
import VoiceWarning from '../components/VoiceWarning'

function Toggle({ checked, onChange, label, desc }: { checked: boolean; onChange: (v: boolean) => void; label: string; desc?: string }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-3">
      <span>
        <span className="block font-medium">{label}</span>
        {desc && <span className="block text-sm text-slate-500">{desc}</span>}
      </span>
      <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="relative mt-1 h-6 w-11 shrink-0 rounded-full bg-slate-300 transition peer-checked:bg-red-600 peer-focus-visible:ring-2 peer-focus-visible:ring-red-300 after:absolute after:top-0.5 after:left-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
    </label>
  )
}

export default function SettingsPage() {
  const { settings, update } = useSettings()
  const { user, signOut } = useAuth()
  const { words, repo, syncState, lastSyncedAt, lastError, pendingCount } = useWords()
  const guestWords = user && !user.isGuest ? loadCache(GUEST_ID).words : []

  const importGuest = () => {
    repo.addWords(guestWords.map((w) => ({ hanzi: w.hanzi, pinyin: w.pinyin, meaning_vi: w.meaning_vi, lesson: w.lesson })))
    clearCache(GUEST_ID)
  }

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-xl font-semibold">Cài đặt</h1>

      <section className="card divide-y divide-slate-100 px-5">
        <Toggle
          label="Bắt buộc đúng thanh điệu"
          desc="Tắt thì chỉ so phần chữ cái (vd: gõ “nihao” cũng được tính đúng cho “nǐ hǎo”)."
          checked={settings.requireTones}
          onChange={(v) => update({ requireTones: v })}
        />
        <div className="pb-3">
          <Toggle
            label="Tô màu theo thanh điệu"
            desc="Pinyin và chữ Hán được tô màu theo thanh, giúp nhớ thanh điệu bằng mắt."
            checked={settings.toneColors}
            onChange={(v) => update({ toneColors: v })}
          />
          {settings.toneColors && <ToneLegend />}
        </div>
        <Toggle
          label="Tự phát âm khi trả lời đúng"
          checked={settings.autoSpeak}
          onChange={(v) => update({ autoSpeak: v })}
        />
        <div className="py-3">
          <label className="mb-1 block font-medium" htmlFor="rate">
            Tốc độ đọc: {settings.speechRate.toFixed(2)}×
          </label>
          <div className="flex items-center gap-3">
            <input
              id="rate"
              type="range"
              min={0.5}
              max={1.3}
              step={0.05}
              value={settings.speechRate}
              onChange={(e) => update({ speechRate: Number(e.target.value) })}
              className="flex-1 accent-red-600"
            />
            <button type="button" className="btn-secondary" onClick={() => speak('你好，欢迎学习中文', settings.speechRate)} disabled={!speechSupported}>
              Nghe thử
            </button>
          </div>
          <div className="mt-2">
            <VoiceWarning />
          </div>
        </div>
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="font-semibold">Tài khoản & đồng bộ</h2>
        <p className="text-sm text-slate-600">
          {user?.isGuest ? (
            <>Bạn đang dùng <b>chế độ khách</b> – dữ liệu chỉ lưu trên máy này.</>
          ) : (
            <>Đăng nhập: <b>{user?.email}</b></>
          )}
        </p>
        <p className="text-sm text-slate-600">
          Tổng số từ: <b>{words.length}</b>
          {!user?.isGuest && (
            <>
              {' '}· Thay đổi chờ đồng bộ: <b>{pendingCount}</b> · Lần đồng bộ cuối:{' '}
              <b>{lastSyncedAt ? new Date(lastSyncedAt).toLocaleString('vi-VN') : 'chưa'}</b>
            </>
          )}
        </p>
        {syncState === 'error' && lastError && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">Lỗi đồng bộ: {lastError}</p>}
        <div className="flex flex-wrap gap-2">
          {!user?.isGuest && (
            <button type="button" className="btn-secondary" onClick={() => void repo.sync()}>
              <RefreshCw size={16} /> Đồng bộ ngay
            </button>
          )}
          <button type="button" className="btn-secondary" onClick={() => exportWordsXlsx(words)} disabled={!words.length}>
            <Download size={16} /> Xuất ra Excel
          </button>
          <button
            type="button"
            className="btn-danger"
            onClick={() => {
              if (pendingCount > 0 && !confirm(`Còn ${pendingCount} thay đổi chưa đồng bộ (đang offline?). Vẫn đăng xuất?`)) return
              void signOut()
            }}
          >
            <LogOut size={16} /> {user?.isGuest ? 'Thoát chế độ khách' : 'Đăng xuất'}
          </button>
        </div>
        {guestWords.length > 0 && (
          <div className="rounded-lg bg-sky-50 p-3 text-sm text-sky-800">
            Có {guestWords.length} từ bạn đã tạo ở chế độ khách trên máy này.{' '}
            <button type="button" className="font-semibold underline" onClick={importGuest}>
              Chuyển vào tài khoản
            </button>
          </div>
        )}
      </section>
    </div>
  )
}
