import { describe, expect, it } from 'vitest'
import { formatFullTime } from '../time'

describe('formatFullTime', () => {
  it('按 年-月-日 时:分:秒 输出并补零', () => {
    const ts = new Date(2026, 0, 5, 3, 4, 9).getTime()
    expect(formatFullTime(ts)).toBe('2026-01-05 03:04:09')
  })

  it('处理两位数的月日与 23 点末尾时间', () => {
    const ts = new Date(2026, 11, 20, 23, 59, 59).getTime()
    expect(formatFullTime(ts)).toBe('2026-12-20 23:59:59')
  })
})
