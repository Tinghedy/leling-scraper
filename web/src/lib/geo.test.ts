import { describe, expect, it } from 'vitest'
import type { Course } from './courseLogic'
import { byDistance, distanceText, groupByDistrict, groupByPlace, heatLevel, km, placeTitle } from './geo'

const c = (id: number, lat: number | null, lng: number | null): Course => ({
  id, course_name: `課${id}`, center: '東區樂齡學習中心', district: '東區', venue: null, weekday: [], start_time: null,
  end_time: null, time_slot: null, domain: null, dates: [], source_type: 'moe_doc', source_urls: [], lat, lng,
})

describe('geo', () => {
  it('km：臺南火車站到赤崁樓約 1 公里', () => {
    const d = km({ lat: 22.9971, lng: 120.2129 }, { lat: 22.99727, lng: 120.2027 })
    expect(d).toBeGreaterThan(0.9)
    expect(d).toBeLessThan(1.2)
  })
  it('distanceText：一公里內用公尺、十公里內留一位小數', () => {
    expect(distanceText(0.01)).toBe('約 50 公尺')
    expect(distanceText(0.34)).toBe('約 350 公尺')
    expect(distanceText(2.345)).toBe('約 2.3 公里')
    expect(distanceText(15.6)).toBe('約 16 公里')
  })
  it('byDistance：近的在前，沒座標的放最後', () => {
    const me = { lat: 23, lng: 120.2 }
    const rows = [c(1, null, null), c(2, 23.1, 120.2), c(3, 23.01, 120.2)]
    expect(byDistance(rows, me).map((r) => r.id)).toEqual([3, 2, 1])
  })
  it('groupByPlace：同一個座標一組；有位置由近到遠，沒座標的一組放最後', () => {
    const g = groupByPlace([c(4, null, null), c(1, 23.1, 120.2), c(2, 23, 120.2), c(3, 23.1, 120.2)], { lat: 23, lng: 120.2 })
    expect(g.map((p) => p.rows.map((r) => r.id))).toEqual([[2], [1, 3], [4]])
    expect(g[2].key).toBe('none')
  })
  it('placeTitle：中心本部的寫「X樂齡中心本部」，其他取最短的寫法、去掉括號', () => {
    const a = { ...c(1, 23, 120), geo: 'center' as const, venue: '本部2樓' }
    const b = { ...c(2, 23, 120), geo: 'center' as const, venue: '本部三樓' }
    expect(placeTitle([a, b])).toBe('東區樂齡中心本部')
    const d = { ...c(3, 23, 120), geo: 'place' as const, venue: '西門據點（國華街二段71巷10號）' }
    expect(placeTitle([d])).toBe('西門據點')
  })
  it('groupByDistrict：一區一組、泡泡放在 anchors；有位置照最近一門由近到遠，沒有就課多的在前', () => {
    const a = { ...c(1, 23.1, 120.2), district: '北區' }
    const b = { ...c(2, 23.0, 120.2), district: '東區' }
    const d = { ...c(3, 23.3, 120.2), district: '東區' }
    const anchors: Record<string, [number, number]> = { 東區: [22.99, 120.22] }
    const g = groupByDistrict([a, b, d], anchors)
    expect(g.map((x) => [x.key, x.rows.length])).toEqual([['東區', 2], ['北區', 1]])
    expect([g[0].lat, g[0].lng]).toEqual([22.99, 120.22])
    expect([g[1].lat, g[1].lng]).toEqual([23.1, 120.2]) // 沒有 anchor：用課的平均座標
    const near = groupByDistrict([a, b, d], anchors, { lat: 23.1, lng: 120.2 })
    expect(near.map((x) => x.key)).toEqual(['北區', '東區'])
    expect(near[1].rows.map((r) => r.id)).toEqual([2, 3]) // 組內由近到遠
  })
  it('heatLevel：數字越小越淺；最多 4 門時 1–4 門剛好對到 1–4 級；課更多時照比例', () => {
    expect([1, 2, 3, 4].map((n) => heatLevel(n, 4))).toEqual([1, 2, 3, 4])
    expect(heatLevel(1, 1)).toBe(1) // 每區都只有 1 門：還是最淺，不是最深
    expect(heatLevel(2, 2)).toBe(2)
    expect([23, 13, 6, 4].map((n) => heatLevel(n, 23))).toEqual([4, 3, 2, 1])
    expect(heatLevel(1, 40)).toBe(1)
    expect(heatLevel(40, 40)).toBe(4)
    expect(heatLevel(25, 40)).toBe(3)
  })
})
