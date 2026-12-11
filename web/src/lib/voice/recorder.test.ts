import { describe, expect, it, vi } from 'vitest'
import { downsample, toWavBase64 } from './recorder'

vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co')
vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon')
const { understandAudio } = await import('./understand')

const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))

describe('toWavBase64', () => {
  it('16kHz 單聲道 16-bit 的 WAV 檔頭', () => {
    const b = bytes(toWavBase64(new Float32Array([0, 0.5, -0.5, 1])))
    const v = new DataView(b.buffer)
    expect(String.fromCharCode(...b.slice(0, 4))).toBe('RIFF')
    expect(String.fromCharCode(...b.slice(8, 12))).toBe('WAVE')
    expect(v.getUint16(22, true)).toBe(1) // 單聲道
    expect(v.getUint32(24, true)).toBe(16000)
    expect(v.getUint16(34, true)).toBe(16) // 16-bit
    expect(v.getUint32(40, true)).toBe(8) // 4 個樣本 × 2 bytes
    expect(v.getInt16(46, true)).toBe(16383) // 0.5 × 32767 去掉小數
    expect(v.getInt16(50, true)).toBe(0x7fff)
  })
})

describe('downsample', () => {
  it('48kHz → 16kHz：長度變三分之一，每三個取平均', () => {
    const out = downsample(new Float32Array([0.3, 0.3, 0.3, 0.6, 0.6, 0.6]), 48000)
    expect(out.length).toBe(2)
    expect(out[0]).toBeCloseTo(0.3)
    expect(out[1]).toBeCloseTo(0.6)
  })
  it('一樣的取樣率就不動', () => {
    const a = new Float32Array([1, 2])
    expect(downsample(a, 16000)).toBe(a)
  })
})

describe('understandAudio', () => {
  const reply = (body: object, status = 200) =>
    vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch
  const EMPTY = { topic: [], keyword: [], weekday: [], slot: [], status: [], district: null, near: false, ask: '' }

  it('送出錄音和之前說過的話，拿回聽到的句子和條件', async () => {
    const f = reply({ ...EMPTY, heard: '運動的', topic: ['健康運動'] })
    const u = await understandAudio('UklGRg==', '我想上課', f)
    expect(u.heard).toBe('運動的')
    expect(u.intent.topic).toEqual(['健康運動'])
    const sent = JSON.parse((f as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls[0][1].body as string)
    expect(sent).toEqual({ audio: 'UklGRg==', context: '我想上課' })
  })
  it('聽不清楚（heard 是空的）→ 丟錯，讓畫面請長輩再說一次', async () => {
    await expect(understandAudio('x', '', reply({ ...EMPTY, heard: '' }))).rejects.toThrow()
  })
  it('伺服器錯誤 → 丟錯', async () => {
    await expect(understandAudio('x', '', reply({ error: 'upstream' }, 502))).rejects.toThrow()
  })
})
