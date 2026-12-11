import { useEffect, useState } from 'react'
import { hasChineseVoice, speechSupported } from '../lib/speech'

/** Cảnh báo khi trình duyệt/máy không có giọng đọc tiếng Trung (chế độ nghe sẽ không có tiếng). */
export default function VoiceWarning() {
  const [ok, setOk] = useState(true)
  useEffect(() => {
    void hasChineseVoice().then(setOk)
  }, [])
  if (ok) return null
  return (
    <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
      {speechSupported ? 'Máy này chưa có giọng đọc tiếng Trung nên có thể không phát âm được.' : 'Trình duyệt này không hỗ trợ phát âm.'}{' '}
      Cách thêm: <b>Windows</b> – Cài đặt → Thời gian & ngôn ngữ → Giọng nói → thêm “Chinese (Simplified)”; <b>Android</b> – Cài đặt → Chuyển văn bản
      thành giọng nói → tải dữ liệu tiếng Trung; <b>iPhone/Mac</b> – Cài đặt → Trợ năng → Nội dung được đọc → Giọng nói → Tiếng Trung. Hoặc dùng
      Chrome/Edge bản mới.
    </div>
  )
}
