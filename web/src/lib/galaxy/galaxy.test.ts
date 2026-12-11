import { describe, expect, it } from 'vitest'
import type { Course } from '../courseLogic'
import { buildGalaxyData } from './buildGalaxyData'
import { classifyTopic } from './classify'
import { GALAXY_TOPICS } from './topics'

const t = (name: string) => GALAXY_TOPICS[classifyTopic(name)]

describe('classifyTopic', () => {
  it('依課名關鍵字分主題', () => {
    expect(t('樂齡太極拳')).toBe('運動舞蹈')
    expect(t('水彩畫入門')).toBe('美術手作')
    expect(t('手機拍照好簡單')).toBe('數位科技')
    expect(t('健腦記憶坊')).toBe('認知健腦')
    expect(t('烏克麗麗')).toBe('音樂歌唱')
  })
  it('順序有意義：防詐優先於數位', () => {
    expect(t('AI 防詐騙')).toBe('法律安全')
  })
  it('對不上的歸其他', () => {
    expect(t('樂齡學習成果發表會')).toBe('其他')
  })
})

const course = (over: Partial<Course>): Course => ({
  id: 0, course_name: 'x', center: 'c', district: '東區', venue: null, weekday: [], start_time: null, end_time: null,
  time_slot: null, domain: null, dates: [], source_type: 'moe_doc', source_urls: [], ...over,
})

describe('buildGalaxyData', () => {
  it('同課名合併：堂數用不重複日期、地區／星期／時段合併', () => {
    const out = buildGalaxyData([
      course({ course_name: '樂齡 太極拳', district: '東區', weekday: ['五'], time_slot: 'morning',
        dates: ['2026-11-01', '2026-11-08'], start_time: '09:00', end_time: '11:00' }),
      course({ course_name: '樂齡太極拳', district: '北區', weekday: ['一'], time_slot: 'afternoon', dates: ['2026-11-08', '2026-11-15'] }),
    ])
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({
      sessions: 3, districts: ['東區', '北區'], weekdays: '一五', timeSlots: ['上午', '下午'], minutes: 120, topic: 1,
    })
  })
  it('沒有日期的課至少算 1 堂，沒課名的跳過', () => {
    const out = buildGalaxyData([course({ course_name: '書法' }), course({ course_name: null })])
    expect(out).toHaveLength(1)
    expect(out[0].sessions).toBe(1)
    expect(out[0].minutes).toBeNull()
  })
})
