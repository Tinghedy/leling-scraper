import { describe as group, expect, it } from 'vitest'
import type { Intent } from './intent'
import { describe, planFor } from './plan'

const I = (over: Partial<Intent>): Intent => ({
  topic: [], keyword: [], weekday: [], slot: [], status: [], district: null, near: false, ...over,
})
const targets = (i: Intent) => planFor(i).map((s) => ('target' in s ? s.target : s.kind))

group('describe：給長輩確認的話', () => {
  it('地區＋時間＋主題', () => {
    expect(describe(I({ district: '東區', near: true, weekday: ['三'], slot: ['morning'], topic: ['健康運動'] })))
      .toBe('東區附近、星期三、上午、健康運動的課')
  })
  it('具體活動', () => {
    expect(describe(I({ keyword: ['太極', '瑜'] }))).toBe('跟「太極、瑜」有關的課')
  })
})

group('planFor：要點哪些按鈕', () => {
  it('地區＋篩選：首頁 → 依地區 → 選區 → 打開篩選 → 勾 → 看結果', () => {
    expect(targets(I({ district: '東區', weekday: ['三'], slot: ['morning'], topic: ['健康運動'] }))).toEqual([
      'nav', 'home-area', 'district-東區', 'filter-open', 'weekday-三', 'slot-morning', 'topic-健康運動', 'filter-done', 'done',
    ])
  })
  it('沒說區：看全台南', () => {
    expect(targets(I({ topic: ['數位科技'] }))).toContain('district-all')
  })
  it('沒有篩選條件就不打開篩選', () => {
    expect(targets(I({ district: '永康區' }))).toEqual(['nav', 'home-area', 'district-永康區', 'done'])
  })
  it('具體活動：走搜尋框，多個字用「或」，區放前面', () => {
    const steps = planFor(I({ keyword: ['太極', '瑜'], district: '東區', weekday: ['二'] }))
    expect(steps.map((s) => s.kind)).toEqual(['nav', 'click', 'type', 'params', 'done'])
    expect(steps[2]).toMatchObject({ kind: 'type', target: 'search', text: '東區 太極或瑜' })
    expect(steps[3]).toMatchObject({ kind: 'params', set: { day: '二' } })
  })
})
