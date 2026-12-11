import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Course } from '../courseLogic'

// 假的 Supabase 設定（測試不會真的連網路，fetch 都用假的）
vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co')
vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon')
const { matchesAnyKeyword, understand } = await import('./understand')

const llmReply = (body: object, status = 200) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch
const EMPTY = { topic: [], keyword: [], weekday: [], slot: [], status: [], district: null, near: false }

describe('understand', () => {
  let f: typeof fetch
  beforeEach(() => { f = llmReply({ ...EMPTY, keyword: ['太極'], ask: '' }) })

  it('規則全聽懂 → 不呼叫 Gemini', async () => {
    const u = await understand('禮拜三早上東區的運動課', f)
    expect(u.source).toBe('rules')
    expect(u.intent.district).toBe('東區')
    expect(f).not.toHaveBeenCalled()
  })

  it('規則聽不懂 → 用 Gemini 的結果', async () => {
    const u = await understand('我膝蓋不好想找不用跑跳的', f)
    expect(u.source).toBe('llm')
    expect(u.intent.keyword).toEqual(['太極'])
    expect(u.ask).toBeNull()
  })

  it('Gemini 要反問 → 帶出反問的話', async () => {
    const u = await understand('有沒有可以交朋友的', llmReply({ ...EMPTY, ask: '您想學哪一類的呢？' }))
    expect(u.ask).toBe('您想學哪一類的呢？')
  })

  it('Gemini 壞掉 → 退回規則，缺資訊時用固定說法反問', async () => {
    const u = await understand('我想上課', llmReply({ error: 'upstream' }, 502))
    expect(u.source).toBe('fallback')
    expect(u.ask).toMatch(/哪一類/)
  })

  it('網路斷掉 → 退回規則', async () => {
    const down = vi.fn(async () => { throw new TypeError('network') }) as unknown as typeof fetch
    const u = await understand('東區附近我膝蓋不好', down)
    expect(u.source).toBe('fallback')
    expect(u.intent.district).toBe('東區')
  })
})

describe('matchesAnyKeyword', () => {
  const c = (course_name: string) => ({ course_name } as Course)
  it('任一個字符合就算', () => {
    expect(matchesAnyKeyword(c('樂活太極拳'), ['太極', '瑜', '伸展'])).toBe(true)
    expect(matchesAnyKeyword(c('椅子瑜珈'), ['太極', '瑜', '伸展'])).toBe(true)
    expect(matchesAnyKeyword(c('有氧舞蹈'), ['太極', '瑜', '伸展'])).toBe(false)
  })
  it('沒有搜尋字＝不篩', () => {
    expect(matchesAnyKeyword(c('有氧舞蹈'), [])).toBe(true)
  })
})
