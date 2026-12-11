import { useState, type FormEvent } from 'react'
import { Mail } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { isGoogleLoginEnabled, isSupabaseConfigured } from '../lib/supabase'

export default function LoginPage() {
  const { signInWithEmail, signInWithGoogle, continueAsGuest } = useAuth()
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState<string | null>(null)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setStatus('sending')
    try {
      await signInWithEmail(email.trim())
      setStatus('sent')
    } catch (err) {
      setStatus('idle')
      setError(err instanceof Error ? err.message : 'Không gửi được email')
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-red-50 to-slate-50 p-4">
      <div className="card w-full max-w-sm p-6">
        <div className="mb-6 text-center">
          <div className="font-han mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-red-600 text-4xl text-white">拼</div>
          <h1 className="text-xl font-semibold">Học Pinyin</h1>
          <p className="mt-1 text-sm text-slate-500">Học từ vựng tiếng Trung qua pinyin</p>
        </div>

        {!isSupabaseConfigured && (
          <div className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            Chưa cấu hình Supabase (thiếu <code>VITE_SUPABASE_URL</code> / <code>VITE_SUPABASE_ANON_KEY</code>). Bạn vẫn có thể dùng thử, dữ
            liệu chỉ lưu trên máy này.
          </div>
        )}

        {isSupabaseConfigured && (
          <>
            {isGoogleLoginEnabled && (
              <>
              <button type="button" className="btn-secondary w-full py-2.5" onClick={() => signInWithGoogle().catch((e) => setError(e.message))}>
                <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                  <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
                  <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
                  <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
                  <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
                </svg>
                Đăng nhập bằng Google
              </button>
              <div className="my-4 flex items-center gap-3 text-xs text-slate-400">
                <div className="h-px flex-1 bg-slate-200" /> hoặc <div className="h-px flex-1 bg-slate-200" />
              </div>
              </>
            )}
            {status === 'sent' ? (
              <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
                Đã gửi link đăng nhập tới <b>{email}</b>. Mở email và bấm vào link để đăng nhập (kiểm tra cả thư mục Spam).
              </div>
            ) : (
              <form onSubmit={onSubmit} className="space-y-3">
                <label className="label" htmlFor="email">Email</label>
                <input
                  id="email"
                  type="email"
                  required
                  className="input"
                  placeholder="ban@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                />
                <button className="btn-primary w-full py-2.5" disabled={status === 'sending'}>
                  <Mail size={16} /> {status === 'sending' ? 'Đang gửi…' : 'Gửi link đăng nhập qua email'}
                </button>
              </form>
            )}
          </>
        )}

        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

        <button type="button" className="btn-ghost mt-4 w-full" onClick={continueAsGuest}>
          Dùng thử không cần đăng nhập
        </button>
        {isSupabaseConfigured && <p className="mt-1 text-center text-xs text-slate-400">Chế độ khách: dữ liệu chỉ lưu trên máy này, không đồng bộ.</p>}
      </div>
    </div>
  )
}
