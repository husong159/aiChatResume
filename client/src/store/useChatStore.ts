import { create } from 'zustand'
import type { Message, Role, Session } from '../types/chat'

const STORAGE_KEY = 'ai-chat-resume-sessions'

interface ChatState {
  sessions: Session[]
  currentSessionId: string | null
  createSession: () => string
  selectSession: (id: string) => void
  deleteSession: (id: string) => void
  editSessionTitle: (id: string, title: string) => void
  clearMessages: (sessionId: string) => void
  addMessage: (sessionId: string, message: { role: Role; content: string }) => string
  updateMessage: (sessionId: string, messageId: string, content: string) => void
  removeMessage: (sessionId: string, messageId: string) => void
}

const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`

/** 从 localStorage 恢复历史会话，读失败就给个空列表，不让整个应用起不来 */
function loadInitialState(): Pick<ChatState, 'sessions' | 'currentSessionId'> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { sessions: [], currentSessionId: null }

    const parsed = JSON.parse(raw) as { sessions?: Session[]; currentSessionId?: string | null }
    const sessions = Array.isArray(parsed.sessions) ? parsed.sessions : []

    return {
      sessions,
      currentSessionId: parsed.currentSessionId ?? sessions[0]?.id ?? null,
    }
  } catch {
    return { sessions: [], currentSessionId: null }
  }
}

export const useChatStore = create<ChatState>((set, get) => ({
  ...loadInitialState(),

  createSession: () => {
    const id = newId()
    const now = Date.now()
    const session: Session = {
      id,
      title: '新对话',
      messages: [],
      createdAt: now,
      updatedAt: now,
    }

    set((state) => ({ sessions: [session, ...state.sessions], currentSessionId: id }))
    return id
  },

  selectSession: (id) => set({ currentSessionId: id }),

  deleteSession: (id) => {
    const { sessions, currentSessionId } = get()
    const rest = sessions.filter((s) => s.id !== id)

    set({
      sessions: rest,
      currentSessionId: currentSessionId === id ? (rest[0]?.id ?? null) : currentSessionId,
    })
  },

  editSessionTitle: (id, title) => {
    const next = title.trim()
    if (!next) return
    set((state) => ({
      sessions: state.sessions.map((s) =>
        s.id === id ? { ...s, title: next, customTitle: true, updatedAt: Date.now() } : s,
      ),
    }))
  },

  clearMessages: (sessionId) => {
    set((state) => ({
      sessions: state.sessions.map((s) =>
        s.id === sessionId ? { ...s, messages: [], updatedAt: Date.now() } : s,
      ),
    }))
  },

  addMessage: (sessionId, message) => {
    const id = newId()
    const full: Message = { ...message, id, createdAt: Date.now() }

    set((state) => ({
      sessions: state.sessions.map((s) => {
        if (s.id !== sessionId) return s

        // 第一条用户消息顺便当成会话标题，列表里才不是一堆「新对话」；
        // 手动编辑过标题（customTitle）则保留用户起的名字，不再自动覆盖
        const title =
          !s.customTitle &&
          s.messages.length === 0 &&
          message.role === 'user' &&
          message.content.trim()
            ? message.content.trim().slice(0, 20)
            : s.title

        return { ...s, title, messages: [...s.messages, full], updatedAt: Date.now() }
      }),
    }))

    return id
  },

  updateMessage: (sessionId, messageId, content) => {
    set((state) => ({
      sessions: state.sessions.map((s) =>
        s.id === sessionId
          ? {
              ...s,
              messages: s.messages.map((m) => (m.id === messageId ? { ...m, content } : m)),
              updatedAt: Date.now(),
            }
          : s,
      ),
    }))
  },

  removeMessage: (sessionId, messageId) => {
    set((state) => ({
      sessions: state.sessions.map((s) =>
        s.id === sessionId ? { ...s, messages: s.messages.filter((m) => m.id !== messageId) } : s,
      ),
    }))
  },
}))

// 任何一次状态变更都落盘，刷新页面会话还在
useChatStore.subscribe((state) => {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ sessions: state.sessions, currentSessionId: state.currentSessionId }),
    )
  } catch {
    // 存储满了就直接跳过，不影响聊天
  }
})
