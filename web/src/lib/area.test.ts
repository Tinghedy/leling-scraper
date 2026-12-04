import { describe, expect, it } from 'vitest'
import { areaView, relaxOptions } from './area'
import { type Course, NO_FILTERS } from './courseLogic'

const base: Course = {
  id: 0, course_name: '體適能', center: 'X', district: '東區', venue: '本部', weekday: ['四'],
  start_time: '14:00', end_time: '15:30', time_slot: 'afternoon', domain: '健康運動',
  dates: ['2026-12-03'], source_type: 'moe_doc', source_urls: [],
}
const c = (id: number, over: Partial<Course>): Course => ({ ...base, id, ...over })
const TODAY = '2026-12-02'
const NB = { 東區: ['北區', '南區'], 北區: ['東區'], 南區: ['東區'], 新營區: [] }
const rows = [c(1, {}), c(2, { district: '北區' }), c(3, { district: '新營區', domain: '藝術手作' }),
  c(4, { district: '南區', weekday: [], start_time: null, time_slot: null })]

describe('areaView', () => {
  it('預設只看住的區＋鄰近區，分兩段', () => {
    const v = areaView(rows, NO_FILTERS, { home: '東區', all: false, picked: null }, NB, TODAY)
    expect(v.shown.map((r) => r.id).sort()).toEqual([1, 2, 4])
    expect(v.sections.map((s) => [s.title, s.rows.length])).toEqual([['東區', 1], ['鄰近區', 2]])
    expect(v.where).toBe('東區和鄰近區')
  })
  it('看全台南：多一段其他區；地圖數字永遠算全部', () => {
    const v = areaView(rows, NO_FILTERS, { home: '東區', all: true, picked: null }, NB, TODAY)
    expect(v.sections.map((s) => s.title)).toEqual(['東區', '鄰近區', '其他區'])
    expect(v.focus).toBeNull()
    expect(v.counts).toEqual({ 東區: 1, 北區: 1, 新營區: 1, 南區: 1 })
  })
  it('點了一區只看那區', () => {
    const v = areaView(rows, NO_FILTERS, { home: '東區', all: false, picked: '新營區' }, NB, TODAY)
    expect(v.sections).toEqual([{ title: '新營區', rows: [rows[2]] }])
    expect(v.where).toBe('只看新營區')
  })
  it('沒選住的區＝全台南一段', () => {
    const v = areaView(rows, NO_FILTERS, { home: null, all: true, picked: null }, NB, TODAY)
    expect(v.sections.map((s) => [s.title, s.rows.length])).toEqual([['全台南', 4]])
  })
  it('主題篩選：不含沒分類的課；選了星期時沒寫時間的課另外放', () => {
    const v = areaView([...rows, c(5, { domain: null })], { ...NO_FILTERS, topic: ['健康運動'], weekday: ['四'] },
      { home: '東區', all: false, picked: null }, NB, TODAY)
    expect(v.shown.map((r) => r.id).sort()).toEqual([1, 2])
    expect(v.shownUnsure.map((r) => r.id)).toEqual([4])
  })
})

describe('relaxOptions', () => {
  it('列出只放寬一個條件各有幾門，0 門的不列', () => {
    const f = { ...NO_FILTERS, topic: ['藝術手作'] }
    const o = relaxOptions(rows, f, { home: '東區', all: false, picked: null }, NB, TODAY)
    expect(o.map((x) => [x.label, x.n])).toEqual([['全台南', 1], ['其他主題', 3]])
  })
  it('點了某區：先建議回到住的區和鄰近區，其他建議加「同區」', () => {
    const f = { ...NO_FILTERS, weekday: ['一'] }
    const o = relaxOptions(rows, f, { home: '東區', all: false, picked: '東區' }, NB, TODAY)
    expect(o.map((x) => x.label)).toEqual(['同區其他星期'])
    const o2 = relaxOptions(rows, { ...f, weekday: ['四'], slot: ['morning'] }, { home: '東區', all: false, picked: '北區' }, NB, TODAY)
    expect(o2.map((x) => x.label)).toEqual(['同區其他時段'])
  })
})
