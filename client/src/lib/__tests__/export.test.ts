import { describe, expect, it } from 'vitest'
import type { Session } from '../../types/chat'
import { buildSessionMarkdown } from '../export'

function makeSession(overrides: Partial<Session> = {}): Session {
  const t = new Date(2026, 11, 20, 9, 5, 7).getTime()
  return {
    id: 's1',
    title: 'React: 防抖问题',
    messages: [
      { id: 'u1', role: 'user', content: '用 TypeScript 写个防抖', createdAt: t },
      {
        id: 'a1',
        role: 'assistant',
        content: '代码如下：\n\n```typescript\nconst debounce = () => {}\n```',
        createdAt: t + 5000,
      },
    ],
    createdAt: t,
    updatedAt: t + 5000,
    ...overrides,
  }
}

describe('buildSessionMarkdown', () => {
  it('包含会话标题、导出时间与消息数量', () => {
    const md = buildSessionMarkdown(makeSession())
    expect(md).toContain('# React: 防抖问题')
    expect(md).toMatch(/导出时间：\d{4}-\d{2}-\d{2} \d{2}:\d{2}/)
    expect(md).toContain('共 2 条消息')
  })

  it('区分「我」和「AI」并带上消息时间', () => {
    const md = buildSessionMarkdown(makeSession())
    expect(md).toContain('**我**（2026-12-20 09:05）')
    expect(md).toContain('**AI**（2026-12-20 09:05）')
  })

  it('原样保留 AI 回复中的 Markdown 代码块', () => {
    const md = buildSessionMarkdown(makeSession())
    expect(md).toContain('```typescript\nconst debounce = () => {}\n```')
  })

  it('跳过内容为空的消息，空标题回退为「新对话」', () => {
    const session = makeSession({
      title: '',
      messages: [
        { id: 'u1', role: 'user', content: '你好', createdAt: 0 },
        { id: 'a1', role: 'assistant', content: '   ', createdAt: 0 },
      ],
    })
    const md = buildSessionMarkdown(session)
    expect(md).toContain('# 新对话')
    expect(md).not.toContain('**AI**')
    expect(md.match(/\*\*我\*\*/g)).toHaveLength(1)
  })
})
