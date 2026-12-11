import { useSearchParams } from 'react-router-dom'
import ToneTrainer from '../components/ToneTrainer'
import PinyinChart from '../components/PinyinChart'
import { ToneLegend } from '../components/PinyinText'

const TABS = [
  { id: 'thanh-dieu', label: 'Luyện nghe thanh điệu' },
  { id: 'bang-pinyin', label: 'Bảng pinyin' },
]

export default function PronunciationPage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'bang-pinyin' ? 'bang-pinyin' : 'thanh-dieu'
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-xl font-semibold">Phát âm</h1>
        <div className="flex rounded-lg bg-slate-100 p-1" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setParams({ tab: t.id })}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${tab === t.id ? 'bg-white text-red-700 shadow-sm' : 'text-slate-600'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <ToneLegend />
      {tab === 'thanh-dieu' ? <ToneTrainer /> : <PinyinChart />}
    </div>
  )
}
