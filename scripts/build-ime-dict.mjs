/**
 * Tạo từ điển cho bộ gõ pinyin → chữ Hán (src/data/ime-dict.txt).
 *
 * Nguồn: từ điển tần suất của jieba (MIT, https://github.com/fxsjy/jieba).
 * Pinyin được sinh bằng pinyin-pro.
 *
 * Cách chạy:
 *   curl -L -o /tmp/jieba-dict.txt https://raw.githubusercontent.com/fxsjy/jieba/master/jieba/dict.txt
 *   node scripts/build-ime-dict.mjs /tmp/jieba-dict.txt
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { pinyin } from 'pinyin-pro'

const [, , input, maxWordsArg] = process.argv
if (!input) {
  console.error('Thiếu đường dẫn tới dict.txt của jieba')
  process.exit(1)
}
const MAX_WORDS = Number(maxWordsArg ?? 40000) // số từ nhiều âm tiết giữ lại
const HAN = /^\p{Script=Han}{1,4}$/u

const chars = []
const words = []
for (const line of readFileSync(input, 'utf8').split('\n')) {
  const [w, f] = line.trim().split(/\s+/)
  if (!w || !HAN.test(w)) continue
  ;(w.length === 1 ? chars : words).push([w, Number(f) || 0])
}
const byFreq = (a, b) => b[1] - a[1]
chars.sort(byFreq)
words.sort(byFreq)

const lines = []
const toNum = (s) => s.replace(/0$/, '5')
const add = ([w, f]) => {
  if (w.length === 1) {
    // Chữ đơn: thêm mọi cách đọc (vd 了: le, liǎo) để gõ cách nào cũng tìm thấy
    // Cách đọc chính giữ nguyên tần suất; cách đọc phụ bị hạ hạng (vd 吗 đọc mǎ hiếm gặp)
    const main = toNum(pinyin(w, { toneType: 'num' }))
    const all = pinyin(w, { toneType: 'num', multiple: true, type: 'array' }).map(toNum)
    for (const py of new Set([main, ...all])) {
      if (/^[a-zü]+[1-5]$/.test(py)) lines.push(`${w}\t${py}\t${py === main ? f : Math.floor(f / 50)}`)
    }
    return
  }
  const py = pinyin(w, { toneType: 'num', type: 'array' }).map(toNum)
  if (py.length !== [...w].length || py.some((s) => !/^[a-zü]+[1-5]$/.test(s))) return
  lines.push(`${w}\t${py.join(' ')}\t${f}`)
}
chars.forEach(add)
words.slice(0, MAX_WORDS).forEach(add)
// Sắp xếp chung theo tần suất để gợi ý từ phổ biến trước
lines.sort((a, b) => Number(b.split('\t')[2]) - Number(a.split('\t')[2]))
const out = lines.map((l) => l.split('\t').slice(0, 2).join('\t')).join('\n') + '\n'
writeFileSync(new URL('../src/data/ime-dict.txt', import.meta.url), out)
console.log(`Đã ghi ${lines.length} mục (${chars.length} chữ đơn, ${Math.min(words.length, MAX_WORDS)} từ), ${(out.length / 1024).toFixed(0)} KB`)

// Danh sách âm tiết pinyin (không dấu, ü viết là v) – dùng để tách âm tiết khi tô màu thanh điệu
const syl = new Set(lines.map((l) => l.split('\t')).filter(([w]) => [...w].length === 1).map(([, p]) => p.replace(/\d/g, '').replace(/ü/g, 'v')))
writeFileSync(
  new URL('../src/data/syllables.ts', import.meta.url),
  `// Tạo tự động bởi scripts/build-ime-dict.mjs – không sửa tay\nexport const SYLLABLES = '${[...syl].sort().join(' ')}'.split(' ')\n`,
)
console.log(`Đã ghi ${syl.size} âm tiết`)
