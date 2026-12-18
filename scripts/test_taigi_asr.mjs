// 測 Gemini 聽不聽得懂台語：把一個資料夾裡的錄音送進已部署的 parse-intent，印出它聽到什麼、解析成什麼。
// 用法：node scripts/test_taigi_asr.mjs <錄音資料夾>
//   錄音用 iPhone 語音備忘錄錄就好（.m4a），檔名寫你說的話，例如「01 我想欲學跳舞.m4a」，方便對照。
//   不是 WAV 的檔案會用 macOS 內建的 afconvert 轉成 16kHz 單聲道 WAV（parse-intent 只收 WAV）。
// 網址和 anon key 從 web/.env.local 讀。
import { readFileSync, readdirSync, mkdtempSync } from 'node:fs'
import { join, extname, basename } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'

const dir = process.argv[2]
if (!dir) {
  console.error('用法：node scripts/test_taigi_asr.mjs <錄音資料夾>')
  process.exit(1)
}

const env = Object.fromEntries(
  readFileSync(new URL('../web/.env.local', import.meta.url), 'utf8')
    .split('\n').filter((l) => /^\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]),
)
const URL_ = env.VITE_SUPABASE_URL
const ANON = env.VITE_SUPABASE_ANON_KEY
if (!URL_ || !ANON) throw new Error('web/.env.local 少了 VITE_SUPABASE_URL 或 VITE_SUPABASE_ANON_KEY')

const AUDIO = ['.wav', '.m4a', '.mp3', '.aac', '.caf', '.aiff']
const files = readdirSync(dir).filter((f) => AUDIO.includes(extname(f).toLowerCase())).sort()
if (!files.length) throw new Error(`${dir} 裡沒有錄音檔`)
const tmp = mkdtempSync(join(tmpdir(), 'taigi-'))

for (const f of files) {
  let path = join(dir, f)
  // 一律轉成 16kHz 單聲道 16-bit，和網頁錄音（recorder.ts）送出去的格式一樣
  const wav = join(tmp, basename(f, extname(f)) + '.wav')
  execFileSync('afconvert', ['-f', 'WAVE', '-d', 'LEI16@16000', '-c', '1', path, wav])
  path = wav
  const audio = readFileSync(path).toString('base64')
  const t0 = Date.now()
  const res = await fetch(`${URL_}/functions/v1/parse-intent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ANON}`, apikey: ANON },
    body: JSON.stringify({ audio }),
  })
  const ms = Date.now() - t0
  const out = await res.json().catch(() => ({}))
  console.log(`\n■ ${f}  （${(ms / 1000).toFixed(1)} 秒，HTTP ${res.status}）`)
  if (!res.ok) { console.log('  錯誤：', out); continue }
  const show = (v) => (Array.isArray(v) ? v.join('、') : v) || '—'
  console.log(`  聽到：${out.heard || '（沒聽清楚）'}`)
  console.log(`  主題：${show(out.topic)}　關鍵字：${show(out.keyword)}　星期：${show(out.weekday)}　時段：${show(out.slot)}`)
  console.log(`  地區：${out.district ?? '—'}　附近：${out.near ? '是' : '否'}${out.ask ? `　反問：${out.ask}` : ''}`)
}
