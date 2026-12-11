import { describe, expect, it } from 'vitest'
import { missing, parseIntent } from './intent'

const p = (s: string) => parseIntent(s).intent

describe('一句話裡什麼都有', () => {
  it('禮拜三早上東區附近的運動課', () => {
    const r = parseIntent('我想找禮拜三早上、東區附近的運動課')
    expect(r.intent).toMatchObject({ topic: ['健康運動'], weekday: ['三'], slot: ['morning'], district: '東區', near: true })
    expect(r.rest).toBe('')
  })
})

describe('星期', () => {
  it('各種說法', () => {
    expect(p('星期二的課').weekday).toEqual(['二'])
    expect(p('拜五').weekday).toEqual(['五'])
    expect(p('週日').weekday).toEqual(['日'])
    expect(p('禮拜天').weekday).toEqual(['日'])
  })
  it('連寫、範圍、週末、平日', () => {
    expect(p('禮拜一三五').weekday).toEqual(['一', '三', '五'])
    expect(p('禮拜一到禮拜三').weekday).toEqual(['一', '二', '三'])
    expect(p('週一至五').weekday).toEqual(['一', '二', '三', '四', '五'])
    expect(p('週末有什麼課').weekday).toEqual(['六', '日'])
    expect(p('平日下午').weekday).toEqual(['一', '二', '三', '四', '五'])
  })
  it('「這禮拜」是本週有課，不是星期', () => {
    const i = p('這禮拜有什麼課')
    expect(i.status).toEqual(['week'])
    expect(i.weekday).toEqual([])
  })
})

describe('時段', () => {
  it('早上、下午、晚上、白天', () => {
    expect(p('上午').slot).toEqual(['morning'])
    expect(p('晚上的課').slot).toEqual(['evening'])
    expect(p('白天').slot).toEqual(['morning', 'afternoon'])
  })
})

describe('地區', () => {
  it('有沒有「區」都認得', () => {
    expect(p('永康有什麼課').district).toBe('永康區')
    expect(p('永康區').district).toBe('永康區')
  })
  it('北門區不會被當成北區', () => {
    expect(p('北門區').district).toBe('北門區')
  })
  it('單字「東」不算（太容易誤認），要說東區', () => {
    expect(p('東西').district).toBeNull()
  })
  it('臺南、台南不是區', () => {
    expect(p('臺南有什麼課').district).toBeNull()
  })
  it('我住安南區 → 看附近', () => {
    expect(p('我住安南區')).toMatchObject({ district: '安南區', near: true })
  })
})

describe('主題與活動', () => {
  it('大類講法 → 主題', () => {
    expect(p('想學手機').topic).toEqual(['數位科技'])
    expect(p('有沒有LINE的課').topic).toEqual(['數位科技'])
  })
  it('具體活動 → 搜課名，不對到主題', () => {
    expect(p('跳舞')).toMatchObject({ keyword: ['舞'], topic: [] })
    expect(p('我想學書法').keyword).toEqual(['書法'])
    expect(p('卡拉OK').keyword).toEqual(['歌'])
  })
})

describe('聽不懂的部分留給 LLM', () => {
  it('間接講法：rest 不是空的', () => {
    const r = parseIntent('我膝蓋不好想找不用跑跳的')
    expect(r.rest).not.toBe('')
  })
  it('全部聽懂：rest 是空的', () => {
    expect(parseIntent('請問禮拜二下午有沒有太極拳').rest).toBe('')
  })
})

describe('該反問什麼', () => {
  it('什麼都沒說 → 問想學什麼', () => {
    expect(missing(p('我想上課'))).toBe('what')
  })
  it('說附近沒說哪區 → 問住哪', () => {
    expect(missing(p('我家附近的運動課'))).toBe('where')
  })
  it('夠了就不問', () => {
    expect(missing(p('東區的運動課'))).toBeNull()
    expect(missing(p('跳舞'))).toBeNull()
  })
})
