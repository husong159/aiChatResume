import { beforeEach, describe, expect, it } from 'vitest'
import { useChatStore } from '../useChatStore'

const STORAGE_KEY = 'ai-chat-resume-sessions'

const getSession = (id: string) => useChatStore.getState().sessions.find((s) => s.id === id)!

describe('useChatStore', () => {
  beforeEach(() => {
    useChatStore.setState({ sessions: [], currentSessionId: null })
    localStorage.clear()
  })

  it('createSession 创建「新对话」并设为当前会话', () => {
    const id = useChatStore.getState().createSession()
    const state = useChatStore.getState()
    expect(state.currentSessionId).toBe(id)
    expect(getSession(id).title).toBe('新对话')
    expect(getSession(id).messages).toEqual([])
  })

  it('第一条用户消息自动生成标题，超过 20 字截断', () => {
    const id = useChatStore.getState().createSession()
    const content = '请帮我用 React 写一个支持自动滚动到底部的聊天消息列表组件'
    useChatStore.getState().addMessage(id, { role: 'user', content })
    expect(getSession(id).title).toBe(content.slice(0, 20))
  })

  it('手动编辑标题后，customTitle 为 true 且不再被自动标题覆盖', () => {
    const id = useChatStore.getState().createSession()
    useChatStore.getState().editSessionTitle(id, '  我的会话  ')
    expect(getSession(id).title).toBe('我的会话')
    expect(getSession(id).customTitle).toBe(true)

    useChatStore.getState().addMessage(id, { role: 'user', content: '这是第一条消息' })
    expect(getSession(id).title).toBe('我的会话')
  })

  it('空白标题不生效', () => {
    const id = useChatStore.getState().createSession()
    useChatStore.getState().editSessionTitle(id, '   ')
    expect(getSession(id).title).toBe('新对话')
    expect(getSession(id).customTitle).toBeUndefined()
  })

  it('deleteSession 删除当前会话后自动切到剩余第一个会话', () => {
    const first = useChatStore.getState().createSession()
    const second = useChatStore.getState().createSession()
    expect(useChatStore.getState().currentSessionId).toBe(second)

    useChatStore.getState().deleteSession(second)
    expect(useChatStore.getState().sessions.map((s) => s.id)).toEqual([first])
    expect(useChatStore.getState().currentSessionId).toBe(first)

    useChatStore.getState().deleteSession(first)
    expect(useChatStore.getState().currentSessionId).toBeNull()
  })

  it('updateMessage / removeMessage 只影响目标消息', () => {
    const id = useChatStore.getState().createSession()
    const msgId = useChatStore.getState().addMessage(id, { role: 'assistant', content: '旧内容' })
    useChatStore.getState().updateMessage(id, msgId, '新内容')
    expect(getSession(id).messages[0].content).toBe('新内容')

    useChatStore.getState().removeMessage(id, msgId)
    expect(getSession(id).messages).toEqual([])
  })

  it('状态变更自动写入 localStorage', () => {
    const id = useChatStore.getState().createSession()
    useChatStore.getState().addMessage(id, { role: 'user', content: '你好' })

    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)!)
    expect(saved.currentSessionId).toBe(id)
    expect(saved.sessions).toHaveLength(1)
    expect(saved.sessions[0].messages[0].content).toBe('你好')
  })
})
