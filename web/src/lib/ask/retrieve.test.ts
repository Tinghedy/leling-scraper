import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Course } from '../courseLogic'
import { askCourse, facts } from './ask'
import { bigrams, type Post, retrieve, snippet } from './retrieve'

const course = (o: Partial<Course> = {}): Course => ({
  id: 1, course_name: '樂齡太極拳班', center: '東區樂齡學習中心', district: '東區', venue: '活動中心',
  weekday: ['三'], start_time: '09:00', end_time: '11:00', time_slot: 'morning', domain: '健康運動',
  dates: ['2026-09-02', '2026-09-30'], source_type: 'moe_doc', source_urls: ['https://moe/1'], ...o,
})
const post = (t: string, o: Partial<Post> = {}): Post => ({ c: '東區樂齡學習中心', d: '2026-08-20', t, u: `https://fb/${t.length}`, ...o })

describe('retrieve', () => {
  it('兩字一組、拿掉符號', () => {
    expect(bigrams('『太極』拳')).toEqual(['太極', '極拳'])
    expect(bigrams('畫')).toEqual(['畫'])
  })

  it('只找同一間中心、講這門課的貼文', () => {
    const posts = [
      post('太極拳班免費開課，歡迎報名'),
      post('太極拳班免費開課，歡迎報名喔', { c: '北區樂齡學習中心' }),
      post('今天書法課大家寫春聯'),
    ]
    const r = retrieve(posts, course(), '要錢嗎')
    expect(r).toHaveLength(1)
    expect(r[0].text).toContain('免費')
  })

  it('課程本身的來源貼文排第一，問題裡的字也加分', () => {
    const src = post('照片分享', { u: 'https://fb/src' })
    const posts = [post('樂齡太極拳班開課囉'), post('樂齡太極拳班費用全免'), src]
    const r = retrieve(posts, course({ source_urls: ['https://fb/src'] }), '費用多少')
    expect(r.map((f) => f.url)).toEqual(['https://fb/src', posts[1].u, posts[0].u])
  })

  it('最多 3 篇', () => {
    const posts = Array.from({ length: 6 }, (_, i) => post('樂齡太極拳班' + 'x'.repeat(i)))
    expect(retrieve(posts, course(), '')).toHaveLength(3)
  })

  it('長貼文切出課名附近那段', () => {
    const long = '一'.repeat(1000) + '太極拳班每週三' + '二'.repeat(1000)
    const s = snippet(long, '太極拳班')
    expect(s).toContain('太極拳班每週三')
    expect(s.length).toBeLessThan(720)
  })
})

describe('askCourse', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('課程資料寫成幾行字', () => {
    expect(facts(course())).toContain('星期：週三')
    expect(facts(course())).toContain('時間：09:00–11:00（上午）')
    expect(facts(course({ venue: null }))).not.toContain('地點')
  })

  it('送出找到的貼文，回答附上用到的貼文網址', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://x.supabase.co')
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon')
    const posts = [post('樂齡太極拳班免費', { u: 'https://fb/a', d: '2026-08-01' })]
    const f = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(init.body as string)
      expect(body.posts).toEqual([{ date: '2026-08-01', text: '樂齡太極拳班免費' }])
      expect(body.course.center).toBe('東區樂齡學習中心')
      return new Response(JSON.stringify({ answer: ' 免費的。 ', found: true, used: [1, 5] }))
    })
    const a = await askCourse(course(), '要錢嗎', { posts, fetch: f as unknown as typeof fetch })
    expect(a).toEqual({ answer: '免費的。', found: true, sources: [{ date: '2026-08-01', url: 'https://fb/a' }] })
  })

  it('函式出錯就丟出（畫面顯示再試一次）', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://x.supabase.co')
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon')
    const f = vi.fn(async () => new Response('{}', { status: 502 }))
    await expect(askCourse(course(), '要錢嗎', { posts: [], fetch: f as unknown as typeof fetch })).rejects.toThrow('502')
  })
})
