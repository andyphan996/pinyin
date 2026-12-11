import { Volume2 } from 'lucide-react'
import { speak, speechSupported } from '../lib/speech'
import { useSettings } from '../contexts/SettingsContext'

export default function SpeakButton({ text, className = '', size = 18 }: { text: string; className?: string; size?: number }) {
  const { settings } = useSettings()
  if (!speechSupported) return null
  return (
    <button
      type="button"
      tabIndex={-1}
      className={`btn-ghost p-2 ${className}`}
      onClick={(e) => {
        e.stopPropagation()
        speak(text, settings.speechRate)
      }}
      title="Phát âm"
      aria-label={`Phát âm ${text}`}
    >
      <Volume2 size={size} />
    </button>
  )
}
