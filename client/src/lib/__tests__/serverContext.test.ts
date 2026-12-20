import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

// 服务端兜底逻辑是 CommonJS，这里直接加载验证与前端行为一致
const require = createRequire(import.meta.url)
const serverContext = require('../../../../server/context.js') as {
  trimToRecentRounds: (
    messages: unknown,
    maxRounds?: number,
  ) => Array<{ role: string; content: string }>
  DEFAULT_MAX_ROUNDS: number
}

const user = (content: string) => ({ role: 'user', content })
const ai = (content: string) => ({ role: 'assistant', content })
const round = (i: number) => [user(`Q${i}`), ai(`A${i}`)]
const history = (rounds: number) => Array.from({ length: rounds }, (_, i) => round(i + 1)).flat()

describe('server/context.js（服务端上下文裁剪）', () => {
  it('默认最多保留 10 轮，超出部分从最早的轮次截掉', () => {
    expect(serverContext.DEFAULT_MAX_ROUNDS).toBe(10)
    const result = serverContext.trimToRecentRounds(history(15))
    expect(result).toHaveLength(20)
    expect(result[0]).toEqual(user('Q6'))
    expect(result[result.length - 1]).toEqual(ai('A15'))
  })

  it('过滤空 assistant 占位并保持以 user 开头', () => {
    const result = serverContext.trimToRecentRounds([ai('孤儿'), user('u1'), ai('  '), ...round(1)])
    expect(result[0]).toEqual(user('u1'))
    expect(result.some((m) => m.role === 'assistant' && m.content.trim() === '')).toBe(false)
  })

  it('非数组输入安全返回空数组', () => {
    expect(serverContext.trimToRecentRounds(null)).toEqual([])
    expect(serverContext.trimToRecentRounds(undefined)).toEqual([])
  })
})
