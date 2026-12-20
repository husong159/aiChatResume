import { describe, expect, it } from 'vitest'
import type { ChatPayload } from '../../api/chat'
import { MAX_CONTEXT_ROUNDS, trimToRecentRounds } from '../context'

const user = (content: string): ChatPayload => ({ role: 'user', content })
const ai = (content: string): ChatPayload => ({ role: 'assistant', content })
const round = (i: number): ChatPayload[] => [user(`Q${i}`), ai(`A${i}`)]
const history = (rounds: number): ChatPayload[] =>
  Array.from({ length: rounds }, (_, i) => round(i + 1)).flat()

describe('trimToRecentRounds', () => {
  it('轮数不超过上限时原样返回', () => {
    const messages = history(5)
    expect(trimToRecentRounds(messages)).toEqual(messages)
  })

  it('超过 10 轮只保留最近 10 轮，且以 user 消息开头', () => {
    const result = trimToRecentRounds(history(15))
    expect(result).toHaveLength(MAX_CONTEXT_ROUNDS * 2)
    expect(result[0]).toEqual(user('Q6'))
    expect(result[result.length - 1]).toEqual(ai('A15'))
    expect(result[0].role).toBe('user')
  })

  it('15 轮历史 + 新提问：保留 9 轮历史 + 新提问，共 19 条', () => {
    const result = trimToRecentRounds([...history(15), user('NEW')])
    expect(result).toHaveLength(19)
    expect(result[0]).toEqual(user('Q7'))
    expect(result[result.length - 1]).toEqual(user('NEW'))
  })

  it('过滤内容为空的 assistant 占位消息', () => {
    const messages = [user('u1'), ai('   '), user('u2'), ai('A2')]
    expect(trimToRecentRounds(messages)).toEqual([user('u1'), user('u2'), ai('A2')])
  })

  it('开头孤立的 assistant 消息会被剥离', () => {
    const result = trimToRecentRounds([ai('孤儿回复'), ...round(1)])
    expect(result).toEqual(round(1))
  })

  it('只有 assistant 消息时原样返回', () => {
    const messages = [ai('A1'), ai('A2')]
    expect(trimToRecentRounds(messages)).toEqual(messages)
  })

  it('非法的 maxRounds（0 / 负数 / NaN）回退到默认 10 轮', () => {
    expect(trimToRecentRounds(history(12), 0)).toHaveLength(20)
    expect(trimToRecentRounds(history(12), -3)).toHaveLength(20)
    expect(trimToRecentRounds(history(12), Number.NaN)).toHaveLength(20)
  })

  it('支持自定义轮数', () => {
    const result = trimToRecentRounds(history(5), 2)
    expect(result).toEqual([...round(4), ...round(5)])
  })

  it('不修改原数组', () => {
    const messages = history(15)
    const snapshot = messages.slice()
    trimToRecentRounds(messages)
    expect(messages).toEqual(snapshot)
  })
})
