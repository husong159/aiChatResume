import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

// 验证本地 Express 与 Vercel 函数共用的代理核心逻辑
const require = createRequire(import.meta.url)
const core = require('../../../../server/core.js') as {
  getConfig: (env?: Record<string, string | undefined>) => {
    apiKey: string
    apiUrl: string
    models: string[]
    defaultModel: string
    maxContextRounds: number
  }
  buildPayloadMessages: (
    messages: Array<{ role: string; content: string }>,
    maxRounds?: number,
    now?: Date,
  ) => Array<{ role: string; content: string }>
}

const user = (content: string) => ({ role: 'user', content })
const ai = (content: string) => ({ role: 'assistant', content })
const round = (i: number) => [user(`Q${i}`), ai(`A${i}`)]
const history = (rounds: number) => Array.from({ length: rounds }, (_, i) => round(i + 1)).flat()

describe('server/core.js getConfig', () => {
  it('未设置环境变量时使用默认模型列表与 10 轮上限，不内置 API Key', () => {
    const config = core.getConfig({})
    expect(config.apiKey).toBe('')
    expect(config.models).toEqual(['glm-4-flash', 'glm-4-air', 'glm-4-zero'])
    expect(config.defaultModel).toBe('glm-4-flash')
    expect(config.maxContextRounds).toBe(10)
  })

  it('支持通过环境变量覆盖配置', () => {
    const config = core.getConfig({
      ZHIPU_API_KEY: 'test-key',
      MODELS: ' model-a , model-b ',
      MODEL: 'model-b',
      MAX_CONTEXT_ROUNDS: '3',
    })
    expect(config.apiKey).toBe('test-key')
    expect(config.models).toEqual(['model-a', 'model-b'])
    expect(config.defaultModel).toBe('model-b')
    expect(config.maxContextRounds).toBe(3)
  })
})

describe('server/core.js buildPayloadMessages', () => {
  it('未传 system 时在最前面注入带当前时间的 system 消息', () => {
    const now = new Date(2026, 11, 20, 9, 0, 0)
    const payload = core.buildPayloadMessages([user('你好')], 10, now)
    expect(payload).toHaveLength(2)
    expect(payload[0].role).toBe('system')
    expect(payload[0].content).toContain('当前时间是')
    expect(payload[0].content).toContain('UTC+8')
    expect(payload[1]).toEqual(user('你好'))
  })

  it('前端已传 system 时不重复注入，并保留在首位', () => {
    const system = { role: 'system', content: '自定义 system' }
    const payload = core.buildPayloadMessages([system, user('你好')], 10)
    expect(payload.filter((m) => m.role === 'system')).toHaveLength(1)
    expect(payload[0]).toBe(system)
    expect(payload).toHaveLength(2)
  })

  it('注入的 system 不占轮数：15 轮历史仍保留最近 10 轮', () => {
    const payload = core.buildPayloadMessages(history(15), 10)
    expect(payload).toHaveLength(21) // 1 条 system + 10 轮（20 条）
    expect(payload[1]).toEqual(user('Q6'))
    expect(payload[20]).toEqual(ai('A15'))
  })

  it('不修改原始 messages 数组', () => {
    const messages = history(12)
    const snapshot = messages.slice()
    core.buildPayloadMessages(messages, 10)
    expect(messages).toEqual(snapshot)
  })
})
