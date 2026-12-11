import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

/** Kiểu luyện: nhìn nghĩa / nhìn chữ Hán / chỉ nghe – rồi gõ pinyin */
export type PracticeMode = 'meaning' | 'hanzi' | 'listen'

export interface Settings {
  requireTones: boolean
  autoSpeak: boolean
  speechRate: number
  practiceSize: number
  /** tô màu pinyin & chữ Hán theo thanh điệu */
  toneColors: boolean
  practiceMode: PracticeMode
}

const DEFAULTS: Settings = {
  requireTones: true,
  autoSpeak: true,
  speechRate: 0.85,
  practiceSize: 20,
  toneColors: true,
  practiceMode: 'meaning',
}
const KEY = 'hocpinyin:settings'

const Ctx = createContext<{ settings: Settings; update: (s: Partial<Settings>) => void } | null>(null)

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(() => {
    try {
      return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
    } catch {
      return DEFAULTS
    }
  })
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(settings))
  }, [settings])
  return <Ctx.Provider value={{ settings, update: (s) => setSettings((p) => ({ ...p, ...s })) }}>{children}</Ctx.Provider>
}

export function useSettings() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useSettings phải nằm trong SettingsProvider')
  return v
}
