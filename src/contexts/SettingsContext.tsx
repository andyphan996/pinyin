import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export interface Settings {
  requireTones: boolean
  autoSpeak: boolean
  speechRate: number
  practiceSize: number
}

const DEFAULTS: Settings = { requireTones: true, autoSpeak: true, speechRate: 0.85, practiceSize: 20 }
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
