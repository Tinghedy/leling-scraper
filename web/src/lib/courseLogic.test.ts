import { describe, expect, it } from 'vitest'
import {
  placeLabel,
  applyFilters, badge, compareCourses, type Course, matches, NO_FILTERS, searchCourses, sessionsText, status, statusOk,
  todayTpe, weekEnd, whenText,
} from './courseLogic'

const base: Course = {
  id: 0, course_name: '體適能', center: '東區樂齡學習中心', district: '東區', venue: '本部', weekday: ['四'],
  start_time: '14:00', end_time: '15:30', time_slot: 'afternoon', domain: '健康運動',
  dates: ['2026-10-01', '2026-12-03', '2026-12-31'], source_type: 'moe_doc', source_urls: [],
}
const c = (over: Partial<Course>): Course => ({ ...base, ...over })
const TODAY = '2026-12-02' // 星期三

describe('日期', () => {
  it('台北時區：UTC 前一天 16:00 已經是台北的隔天', () => {
    expect(todayTpe(new Date('2026-12-01T16:30:00Z'))).toBe('2026-12-02')
  })
  it('本週日', () => {
    expect(weekEnd(TODAY)).toBe('2026-12-06')
    expect(weekEnd('2026-12-06')).toBe('2026-12-06')
  })
})

describe('status', () => {
  it('進行中、即將開課、已結束、沒日期', () => {
    expect(status(base, TODAY)).toBe('ongoing')
    expect(status(c({ dates: ['2026-12-10'] }), TODAY)).toBe('upcoming')
    expect(status(c({ dates: ['2026-11-01'] }), TODAY)).toBe('ended')
    expect(status(c({ dates: [] }), TODAY)).toBe('unknown')
  })
  it('最後一堂是今天還算進行中', () => {
    expect(status(c({ dates: ['2026-11-01', TODAY] }), TODAY)).toBe('ongoing')
  })
})

describe('matches', () => {
  it('沒選星期時段＝符合', () => expect(matches(base, [], [])).toBe('yes'))
  it('星期不符', () => expect(matches(base, ['一'], [])).toBeNull())
  it('時段不符', () => expect(matches(base, [], ['morning'])).toBeNull())
  it('沒寫星期或時間＝無法確定', () => {
    expect(matches(c({ weekday: [] }), ['一'], [])).toBe('maybe')
    expect(matches(c({ start_time: null }), [], ['morning'])).toBe('maybe')
  })
})

describe('篩選', () => {
  it('預設不含已結束的課', () => {
    const rows = [base, c({ id: 1, dates: ['2026-11-01'] })]
    expect(applyFilters(rows, NO_FILTERS, TODAY).map((r) => r.id)).toEqual([0])
    expect(applyFilters(rows, { ...NO_FILTERS, ended: true }, TODAY)).toHaveLength(2)
  })
  it('本週有課：今天到週日之間有上課日', () => {
    expect(statusOk(base, ['week'], TODAY)).toBe(true) // 12/3
    expect(statusOk(c({ dates: ['2026-12-10'] }), ['week'], TODAY)).toBe(false)
  })
})

describe('排序', () => {
  it('下一堂近的在前；沒時間的排後面；已結束的最後', () => {
    const soon = c({ id: 1, dates: ['2026-12-03'] })
    const later = c({ id: 2, dates: ['2026-12-20'] })
    const noClock = c({ id: 3, start_time: null, dates: ['2026-12-03'] })
    const ended = c({ id: 4, dates: ['2026-11-01'] })
    const sorted = [ended, noClock, later, soon].sort((a, b) => compareCourses(a, b, TODAY))
    expect(sorted.map((r) => r.id)).toEqual([1, 2, 3, 4])
  })
})

describe('文字', () => {
  it('時間、堂數、徽章', () => {
    expect(whenText(base)).toBe('週四 14:00–15:30')
    expect(sessionsText(base)).toBe('共 3 堂（10/1～12/31）')
    expect(badge(base, TODAY)).toEqual(['ongoing', '進行中 · 下一堂 12/3'])
    expect(badge(base, '2026-12-03')).toEqual(['ongoing', '進行中 · 今天上課'])
  })
})

describe('searchCourses', () => {
  const mk = (id: number, course_name: string, venue: string | null = null): Course => ({
    id, course_name, center: '東區樂齡學習中心', district: '東區', venue, weekday: [], start_time: null, end_time: null,
    time_slot: null, domain: null, dates: [], source_type: 'moe_doc', source_urls: [],
  })
  const rows = [mk(1, '樂齡太極拳'), mk(2, '手機攝影', '臺南市東區公所'), mk(3, '烏克麗麗')]
  it('比對課名、地點，臺／台視為相同，每個字都要中', () => {
    expect(searchCourses(rows, '太極').map((c) => c.id)).toEqual([1])
    expect(searchCourses(rows, '台南 手機').map((c) => c.id)).toEqual([2])
    expect(searchCourses(rows, '東區').length).toBe(3)
    expect(searchCourses(rows, '  ')).toEqual([])
  })
  it('「或」：有任一個就算，可以和空白（都要有）一起用', () => {
    expect(searchCourses(rows, '太極或烏克').map((c) => c.id)).toEqual([1, 3])
    expect(searchCourses(rows, '東區 太極或手機').map((c) => c.id)).toEqual([1, 2])
    expect(searchCourses(rows, '或').length).toBe(3)
  })
})

describe('placeLabel', () => {
  const p = (address: string | null, venue: string | null, district = '東區') => placeLabel({ address, venue, district })
  it('有路名寫路名', () => {
    expect(p('臺南市下營區中山路二段159號', '海墘本家')).toBe('中山路二段')
    expect(p(null, '東區林森路一段 100 號')).toBe('林森路一段')
  })
  it('沒路名寫地點名稱，去掉括號、地址、區名', () => {
    expect(p('臺南市左鎮區中正里171-3號', '左中社區關懷據點(中正里171-3 號)', '左鎮區')).toBe('左中社區關懷據點')
    expect(p('臺南市六甲區六甲國中', '六甲國中 視聽教室', '六甲區')).toBe('六甲國中')
    expect(p(null, '安南區南興國小樂齡中心', '安南區')).toBe('南興國小樂齡中心')
    expect(p(null, '將軍區民老人文康活動中心', '將軍區')).toBe('將軍區民老人文康活動中心')
    expect(p('臺南市龍崎區龍船里5鄰11號', '紫竹據點(拓點)龍崎區龍船里5鄰11號', '龍崎區')).toBe('紫竹據點')
  })
  it('地點太空泛寫里名', () => {
    expect(p('臺南市大內區環湖里56號', '活動中心', '大內區')).toBe('環湖里')
    expect(p('臺南市麻豆區南勢里168號', '中心本部(麻豆區南勢里168號)', '麻豆區')).toBe('南勢里')
    expect(p(null, null)).toBeNull()
  })
})
