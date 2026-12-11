let zhVoice: SpeechSynthesisVoice | null | undefined

function pickVoice(): SpeechSynthesisVoice | null {
  if (typeof speechSynthesis === 'undefined') return null
  const voices = speechSynthesis.getVoices()
  return (
    voices.find((v) => v.lang === 'zh-CN') ??
    voices.find((v) => v.lang.replace('_', '-').toLowerCase().startsWith('zh-cn')) ??
    voices.find((v) => v.lang.toLowerCase().startsWith('zh')) ??
    null
  )
}

if (typeof speechSynthesis !== 'undefined') {
  speechSynthesis.addEventListener?.('voiceschanged', () => {
    zhVoice = pickVoice()
  })
}

export const speechSupported = typeof speechSynthesis !== 'undefined'

/** Đọc chữ Hán bằng giọng tiếng Trung (Web Speech API). */
export function speak(text: string, rate = 0.85) {
  if (!speechSupported || !text) return
  if (zhVoice === undefined) zhVoice = pickVoice()
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'zh-CN'
  u.rate = rate
  if (zhVoice) u.voice = zhVoice
  speechSynthesis.speak(u)
}
