import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'

export interface AppUser {
  id: string
  email: string | null
  isGuest: boolean
}

interface AuthValue {
  user: AppUser | null
  loading: boolean
  signInWithEmail: (email: string) => Promise<void>
  signInWithGoogle: () => Promise<void>
  continueAsGuest: () => void
  signOut: () => Promise<void>
}

export const GUEST_ID = 'guest'
const GUEST_KEY = 'hocpinyin:guest'
const LAST_USER_KEY = 'hocpinyin:last-user'

const Ctx = createContext<AuthValue | null>(null)

function redirectUrl() {
  return window.location.origin + '/'
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const guest = localStorage.getItem(GUEST_KEY) === '1'
    if (!supabase) {
      setUser(guest ? { id: GUEST_ID, email: null, isGuest: true } : null)
      setLoading(false)
      return
    }
    const apply = (u: { id: string; email?: string | null } | null) => {
      if (u) {
        localStorage.removeItem(GUEST_KEY)
        localStorage.setItem(LAST_USER_KEY, JSON.stringify({ id: u.id, email: u.email ?? null }))
        setUser({ id: u.id, email: u.email ?? null, isGuest: false })
      } else if (localStorage.getItem(GUEST_KEY) === '1') {
        setUser({ id: GUEST_ID, email: null, isGuest: true })
      } else if (!navigator.onLine && localStorage.getItem(LAST_USER_KEY)) {
        // Offline và phiên đăng nhập chưa làm mới được: vẫn cho dùng dữ liệu đã lưu trên máy
        const last = JSON.parse(localStorage.getItem(LAST_USER_KEY)!) as { id: string; email: string | null }
        setUser({ id: last.id, email: last.email, isGuest: false })
      } else {
        setUser(null)
      }
    }
    supabase.auth.getSession().then(({ data }) => {
      apply(data.session?.user ?? null)
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') localStorage.removeItem(LAST_USER_KEY)
      if (event === 'INITIAL_SESSION') return
      apply(session?.user ?? null)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  const signInWithEmail = useCallback(async (email: string) => {
    if (!supabase) throw new Error('Chưa cấu hình Supabase')
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectUrl() } })
    if (error) throw error
  }, [])

  const signInWithGoogle = useCallback(async () => {
    if (!supabase) throw new Error('Chưa cấu hình Supabase')
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirectUrl() } })
    if (error) throw error
  }, [])

  const continueAsGuest = useCallback(() => {
    localStorage.setItem(GUEST_KEY, '1')
    setUser({ id: GUEST_ID, email: null, isGuest: true })
  }, [])

  const signOut = useCallback(async () => {
    localStorage.removeItem(GUEST_KEY)
    localStorage.removeItem(LAST_USER_KEY)
    if (supabase) await supabase.auth.signOut().catch(() => undefined)
    setUser(null)
  }, [])

  return (
    <Ctx.Provider value={{ user, loading, signInWithEmail, signInWithGoogle, continueAsGuest, signOut }}>
      {children}
    </Ctx.Provider>
  )
}

export function useAuth() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth phải nằm trong AuthProvider')
  return v
}
