import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** null nếu chưa cấu hình biến môi trường (khi đó chỉ dùng được chế độ khách). */
export const supabase: SupabaseClient | null =
  url && anonKey && !url.includes('xxxxxxxx')
    ? createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
    : null

export const isSupabaseConfigured = supabase !== null

/** Nút "Đăng nhập bằng Google" chỉ hiện khi đặt VITE_ENABLE_GOOGLE_LOGIN=true (cần cấu hình Google trong Supabase trước). */
export const isGoogleLoginEnabled = isSupabaseConfigured && import.meta.env.VITE_ENABLE_GOOGLE_LOGIN === 'true'
