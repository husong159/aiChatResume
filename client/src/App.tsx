import { useEffect, useRef, useState } from 'react'
import InputArea from './components/InputArea'
import MessageList from './components/MessageList'
import SessionList from './components/SessionList'
import { getModels, streamChat } from './api/chat'
import type { ChatPayload } from './api/chat'
import { describeError } from './lib/errors'
import type { ErrorInfo } from './lib/errors'
import { trimToRecentRounds } from './lib/context'
import { downloadSession } from './lib/export'
import { useChatStore } from './store/useChatStore'
import { useVisualViewportHeight } from './hooks/useVisualViewportHeight'

export default function App() {
  const sessions = useChatStore((s) => s.sessions)
  const currentSessionId = useChatStore((s) => s.currentSessionId)
  const createSession = useChatStore((s) => s.createSession)
  const selectSession = useChatStore((s) => s.selectSession)
  const deleteSession = useChatStore((s) => s.deleteSession)
  const editSessionTitle = useChatStore((s) => s.editSessionTitle)
  const clearMessages = useChatStore((s) => s.clearMessages)
  const addMessage = useChatStore((s) => s.addMessage)
  const updateMessage = useChatStore((s) => s.updateMessage)
  const removeMessage = useChatStore((s) => s.removeMessage)

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<ErrorInfo | null>(null)
  // 是否展示「重试」按钮（render 阶段不能直接读 ref，用 state 同步标记）
  const [canRetry, setCanRetry] = useState(false)
  const [models, setModels] = useState<string[]>(['glm-4-flash'])
  const [selectedModel, setSelectedModel] = useState('glm-4-flash')
  const [showModelMenu, setShowModelMenu] = useState(false)
  // 移动端抽屉式侧边栏开关（桌面端侧边栏常显，不受影响）
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [theme, setTheme] = useState<'light' | 'dark'>(
    (localStorage.getItem('theme') as 'light' | 'dark') || 'light',
  )
  const abortRef = useRef<AbortController | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  // 记录最近一次失败的请求，点「重试」时直接复用，不会重复添加用户消息
  const retryRef = useRef<{ sessionId: string; payload: ChatPayload[] } | null>(null)

  useVisualViewportHeight()

  const currentSession = sessions.find((s) => s.id === currentSessionId) ?? null
  const messages = currentSession?.messages ?? []

  // 抽屉打开时按 Esc 关闭
  useEffect(() => {
    if (!sidebarOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSidebarOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [sidebarOpen])

  // 主题切换处理
  useEffect(() => {
    localStorage.setItem('theme', theme)
    // 同时也给 body 或 html 加上类名
    document.documentElement.className = `${theme}-theme`
  }, [theme])

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
  }

  // 点击外部关闭菜单
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowModelMenu(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // 首次打开：获取模型列表
  useEffect(() => {
    getModels().then((list) => {
      setModels(list)
      if (list.length > 0) setSelectedModel(list[0])
    })
  }, [])

  // 首次打开：有历史就恢复第一个会话，没有就自动建一个，进来直接能打字
  useEffect(() => {
    const state = useChatStore.getState()
    if (state.currentSessionId) return
    if (state.sessions.length > 0) state.selectSession(state.sessions[0].id)
    else state.createSession()
  }, [])

  /** 发起一次流式请求：新建 AI 气泡 → 边收边更新 → 失败时展示错误条并记录重试信息 */
  const runStream = async (sessionId: string, payload: ChatPayload[]) => {
    const assistantId = addMessage(sessionId, { role: 'assistant', content: '' })
    const controller = new AbortController()
    abortRef.current = controller
    setLoading(true)
    setError(null)
    setCanRetry(false)

    try {
      await streamChat(payload, {
        model: selectedModel,
        signal: controller.signal,
        onDelta: (full) => updateMessage(sessionId, assistantId, full),
      })
      retryRef.current = null
    } catch (e) {
      const info = describeError(e)

      // 一个字都没出来的空气泡直接删掉，别留个空气泡在页面上
      const bubble = useChatStore
        .getState()
        .sessions.find((s) => s.id === sessionId)
        ?.messages.find((m) => m.id === assistantId)
      if (!bubble?.content) removeMessage(sessionId, assistantId)

      // 用户自己点的停止：不算错误，也不提示
      if (info.code === 'aborted') return

      retryRef.current = { sessionId, payload }
      setCanRetry(true)
      setError(info)
    } finally {
      setLoading(false)
      abortRef.current = null
    }
  }

  const handleSend = async (text: string) => {
    if (loading) return
    setError(null)
    setCanRetry(false)
    retryRef.current = null

    const sessionId = currentSessionId ?? createSession()
    // 注意：新消息还没进 store，先取出历史再追加，否则会漏掉刚发的这句
    const history = useChatStore.getState().sessions.find((s) => s.id === sessionId)?.messages ?? []

    addMessage(sessionId, { role: 'user', content: text })

    const fullPayload: ChatPayload[] = [
      ...history.map((m) => ({ role: m.role, content: m.content })),
      { role: 'user', content: text },
    ]
    // 最多只带最近 10 轮对话发给模型，历史再长也不会把 token 烧光
    const payload = trimToRecentRounds(fullPayload)

    await runStream(sessionId, payload)
  }

  const handleRetry = async () => {
    if (loading) return
    const failed = retryRef.current
    if (!failed) return

    const exists = useChatStore.getState().sessions.some((s) => s.id === failed.sessionId)
    if (!exists) {
      retryRef.current = null
      setCanRetry(false)
      setError(null)
      return
    }

    // 失败后用户可能切到了别的会话，重试时切回原会话再重新请求
    if (useChatStore.getState().currentSessionId !== failed.sessionId) {
      selectSession(failed.sessionId)
    }

    await runStream(failed.sessionId, failed.payload)
  }

  const handleStop = () => abortRef.current?.abort()

  return (
    <div className={`app ${theme}-theme`}>
      <SessionList
        sessions={sessions}
        currentSessionId={currentSessionId}
        selectedModel={selectedModel}
        theme={theme}
        open={sidebarOpen}
        onToggleTheme={toggleTheme}
        onSelect={(id) => {
          setSidebarOpen(false)
          if (loading) return
          selectSession(id)
        }}
        onCreate={() => {
          setSidebarOpen(false)
          if (loading) return
          createSession()
        }}
        onDelete={deleteSession}
        onEdit={editSessionTitle}
      />

      {sidebarOpen && (
        <div className="sidebar-mask" aria-hidden="true" onClick={() => setSidebarOpen(false)} />
      )}

      <main className="chat-main">
        <header className="chat-header">
          <div className="header-left">
            <button
              type="button"
              className="menu-btn"
              aria-label="打开会话列表"
              onClick={() => setSidebarOpen(true)}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="M4 6h16" />
                <path d="M4 12h16" />
                <path d="M4 18h16" />
              </svg>
            </button>
            <div className="chat-title">{currentSession?.title || '新对话'}</div>
          </div>
          <div className="header-right">
            {models.length > 1 ? (
              <div className="model-selector" ref={menuRef}>
                <div
                  className={`model-trigger ${showModelMenu ? 'active' : ''}`}
                  onClick={() => !loading && setShowModelMenu(!showModelMenu)}
                >
                  {selectedModel}
                  <svg
                    className="arrow-icon"
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </div>
                {showModelMenu && (
                  <div className="model-menu">
                    {models.map((m) => (
                      <div
                        key={m}
                        className={`model-item ${selectedModel === m ? 'selected' : ''}`}
                        onClick={() => {
                          setSelectedModel(m)
                          setShowModelMenu(false)
                        }}
                      >
                        {m}
                        {selectedModel === m && (
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <span className="model-tag">{models[0] || 'glm-4-flash'}</span>
            )}
            {messages.length > 0 && (
              <>
                <button
                  type="button"
                  className="icon-btn"
                  title="下载当前会话（Markdown）"
                  aria-label="下载当前会话"
                  onClick={() => currentSession && downloadSession(currentSession)}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                </button>
                <button
                  type="button"
                  className="text-btn"
                  onClick={() => {
                    if (currentSession) clearMessages(currentSession.id)
                    retryRef.current = null
                    setCanRetry(false)
                    setError(null)
                  }}
                >
                  清空当前对话
                </button>
              </>
            )}
          </div>
        </header>

        <MessageList messages={messages} />

        {error && (
          <div className="error-tip" role="alert">
            <span className="error-badge" aria-hidden="true">
              !
            </span>
            <div className="error-body">
              <div className="error-title">{error.title}</div>
              <div className="error-desc">{error.message}</div>
            </div>
            {error.retryable && canRetry && (
              <button
                type="button"
                className="error-retry"
                onClick={handleRetry}
                disabled={loading}
              >
                重试
              </button>
            )}
            <button
              type="button"
              className="error-close"
              aria-label="关闭错误提示"
              onClick={() => setError(null)}
            >
              ×
            </button>
          </div>
        )}

        <InputArea loading={loading} onSend={handleSend} onStop={handleStop} />
      </main>
    </div>
  )
}
