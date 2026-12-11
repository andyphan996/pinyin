import { NavLink, Outlet } from 'react-router-dom'
import { BookOpen, CloudOff, Cloud, Keyboard, List, RefreshCw, Repeat, Settings, AlertTriangle, HardDrive, AudioLines } from 'lucide-react'
import { useWords } from '../contexts/WordsContext'

const NAV = [
  { to: '/hoc', label: 'Học', icon: BookOpen },
  { to: '/luyen-tap', label: 'Luyện tập', icon: Keyboard },
  { to: '/on-tap', label: 'Ôn tập', icon: Repeat },
  { to: '/phat-am', label: 'Phát âm', icon: AudioLines },
  { to: '/tu-vung', label: 'Từ vựng', icon: List },
  { to: '/cai-dat', label: 'Cài đặt', icon: Settings },
]

function SyncBadge() {
  const { syncState, pendingCount, repo, lastError } = useWords()
  const map = {
    'local-only': { icon: HardDrive, text: 'Lưu trên máy', cls: 'text-slate-500' },
    idle: { icon: Cloud, text: pendingCount ? `${pendingCount} thay đổi chờ` : 'Đã đồng bộ', cls: 'text-emerald-600' },
    syncing: { icon: RefreshCw, text: 'Đang đồng bộ…', cls: 'text-sky-600' },
    offline: { icon: CloudOff, text: pendingCount ? `Offline · ${pendingCount} chờ` : 'Offline', cls: 'text-amber-600' },
    error: { icon: AlertTriangle, text: 'Lỗi đồng bộ', cls: 'text-red-600' },
  }[syncState]
  const Icon = map.icon
  return (
    <button
      type="button"
      onClick={() => void repo.sync()}
      title={lastError ? `Lỗi: ${lastError}. Bấm để thử lại.` : 'Bấm để đồng bộ ngay'}
      className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium hover:bg-slate-100 ${map.cls}`}
    >
      <Icon size={14} className={syncState === 'syncing' ? 'animate-spin' : ''} />
      {map.text}
    </button>
  )
}

export default function Layout() {
  return (
    <div className="min-h-screen pb-20 md:pb-0">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4">
          <NavLink to="/" className="flex items-center gap-2 font-semibold text-slate-900">
            <span className="font-han flex h-8 w-8 items-center justify-center rounded-lg bg-red-600 text-lg text-white">拼</span>
            <span className="hidden sm:inline">Học Pinyin</span>
          </NavLink>
          <nav className="hidden flex-1 items-center gap-1 md:flex">
            {NAV.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                    isActive ? 'bg-red-50 text-red-700' : 'text-slate-600 hover:bg-slate-100'
                  }`
                }
              >
                <Icon size={16} />
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto">
            <SyncBadge />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">
        <Outlet />
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${isActive ? 'text-red-600' : 'text-slate-500'}`
            }
          >
            <Icon size={20} />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
