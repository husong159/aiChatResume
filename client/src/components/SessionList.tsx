import { useState } from 'react'
import type { Session } from '../types/chat'
import EditTitleModal from './EditTitleModal'

interface Props {
  sessions: Session[]
  currentSessionId: string | null
  selectedModel: string
  theme: 'light' | 'dark'
  /** 移动端抽屉是否展开 */
  open: boolean
  onToggleTheme: () => void
  onSelect: (id: string) => void
  onCreate: () => void
  onDelete: (id: string) => void
  onEdit: (id: string, title: string) => void
}

function formatTime(ts: number) {
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export default function SessionList({
  sessions,
  currentSessionId,
  selectedModel,
  theme,
  open,
  onToggleTheme,
  onSelect,
  onCreate,
  onDelete,
  onEdit,
}: Props) {
  // 当前正在编辑标题的会话，null 表示弹窗关闭
  const [editingSession, setEditingSession] = useState<Session | null>(null)

  return (
    <aside className={`sidebar${open ? ' open' : ''}`}>
      <div className="sidebar-head">
        <div className="sidebar-logo-area">
          <span className="logo">AI Chat</span>
          <span className="logo-sub">{selectedModel}</span>
        </div>
        <button
          type="button"
          className="theme-toggle"
          onClick={onToggleTheme}
          title={theme === 'light' ? '切换到黑夜模式' : '切换到白天模式'}
        >
          {theme === 'light' ? (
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
              <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
            </svg>
          ) : (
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
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2" />
              <path d="M12 20v2" />
              <path d="m4.93 4.93 1.41 1.41" />
              <path d="m17.66 17.66 1.41 1.41" />
              <path d="M2 12h2" />
              <path d="M20 12h2" />
              <path d="m6.34 17.66-1.41 1.41" />
              <path d="m19.07 4.93-1.41 1.41" />
            </svg>
          )}
        </button>
      </div>

      <button type="button" className="new-chat" onClick={onCreate}>
        + 新建对话
      </button>

      {sessions.length === 0 ? (
        <div className="sidebar-empty">还没有会话</div>
      ) : (
        <ul className="session-list">
          {sessions.map((session) => (
            <li
              key={session.id}
              className={`session-item${session.id === currentSessionId ? ' active' : ''}`}
              onClick={() => onSelect(session.id)}
            >
              <div className="session-meta">
                <div className="session-title">{session.title || '新对话'}</div>
                <div className="session-time">{formatTime(session.updatedAt)}</div>
              </div>
              <button
                type="button"
                className="del"
                aria-label="删除会话"
                data-tooltip="删除"
                onClick={(e) => {
                  e.stopPropagation()
                  onDelete(session.id)
                }}
              >
                ×
              </button>
              <button
                type="button"
                className="edit"
                aria-label="编辑会话名称"
                data-tooltip="编辑"
                onClick={(e) => {
                  e.stopPropagation()
                  setEditingSession(session)
                }}
              >
                ✎
              </button>
            </li>
          ))}
        </ul>
      )}

      {editingSession && (
        <EditTitleModal
          initialTitle={editingSession.title}
          onCancel={() => setEditingSession(null)}
          onConfirm={(title) => {
            onEdit(editingSession.id, title)
            setEditingSession(null)
          }}
        />
      )}
    </aside>
  )
}
