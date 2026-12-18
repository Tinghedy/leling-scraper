// 聽聽看雅婷的台語聲音：把一句話合成成 WAV 存檔並播放（macOS afplay）。
// 用法：
//   YATING_API_KEY=你的金鑰 node scripts/test_taigi_tts.mjs "這堂課在星期三早上九點"   ← 還沒部署，直接打雅婷
//   node scripts/test_taigi_tts.mjs "這堂課在星期三早上九點"                          ← 已部署 speak-taigi，走 Supabase
//   可加 VOICE=tai_male_1（tai_female_1／tai_male_1／tai_female_2）、SPEED=0.85
// 最要緊的測試：國語寫的句子（Gemini 回答都是國語），台語聲音唸起來自不自然。
import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const text = process.argv[2] ?? '您好，這堂太極拳在星期三早上九點，在永康區的樂齡中心上課。'
const voice = process.env.VOICE ?? 'tai_female_1'
const speed = Number(process.env.SPEED ?? 0.85)
const out = `taigi-${voice}.wav`
let wav

if (process.env.YATING_API_KEY) {
  const res = await fetch('https://tts.api.yating.tw/v2/speeches/short', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', key: process.env.YATING_API_KEY },
    body: JSON.stringify({
      input: { text, type: 'text' },
      voice: { model: voice, speed, pitch: 1, energy: 1 },
      audioConfig: { encoding: 'LINEAR16', sampleRate: '16K' },
    }),
  })
  const body = await res.json()
  if (res.status !== 201) throw new Error(`雅婷回 ${res.status}：${JSON.stringify(body)}`)
  wav = Buffer.from(body.audioContent, 'base64')
} else {
  const env = Object.fromEntries(
    readFileSync(new URL('../web/.env.local', import.meta.url), 'utf8')
      .split('\n').filter((l) => /^\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]),
  )
  const res = await fetch(`${env.VITE_SUPABASE_URL}/functions/v1/speak-taigi`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.VITE_SUPABASE_ANON_KEY}`, apikey: env.VITE_SUPABASE_ANON_KEY },
    body: JSON.stringify({ text, voice, speed }),
  })
  if (!res.ok) throw new Error(`speak-taigi 回 ${res.status}：${await res.text()}`)
  wav = Buffer.from(await res.arrayBuffer())
}

writeFileSync(out, wav)
console.log(`存好了：${out}（${(wav.length / 1024).toFixed(0)} KB），播放中…`)
execFileSync('afplay', [out])
