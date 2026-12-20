import { useEffect, useMemo, useRef } from 'react'
import type { MouseEvent } from 'react'
import type { Message } from '../types/chat'
import { copyText, renderMarkdown } from '../lib/markdown'
import { formatFullTime } from '../lib/time'

interface Props {
  messages: Message[]
}

/** AI 消息内容：marked 解析 + highlight.js 高亮 + 代码块复制 */
function MarkdownContent({ content }: { content: string }) {
  // 内容不变时不重复解析；流式追加时只重算正在变化的那条消息
  const html = useMemo(() => renderMarkdown(content), [content])

  // 事件委托：处理所有代码块的「复制」按钮
  const handleClick = async (e: MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    const btn = target.closest('.copy-btn') as HTMLButtonElement | null
    if (!btn) return

    const encoded = btn.dataset.code
    if (encoded === undefined) return

    let code: string
    try {
      code = decodeURIComponent(encoded)
    } catch {
      code = encoded
    }

    const ok = await copyText(code)
    btn.textContent = ok ? '已复制 ✓' : '复制失败'
    btn.classList.toggle('copied', ok)
    window.setTimeout(() => {
      // 流式刷新可能已经替换掉旧的按钮节点
      if (!btn.isConnected) return
      btn.textContent = '复制'
      btn.classList.remove('copied')
    }, 1500)
  }

  return (
    <div className="markdown" onClick={handleClick} dangerouslySetInnerHTML={{ __html: html }} />
  )
}

export default function MessageList({ messages }: Props) {
  const bottomRef = useRef<HTMLDivElement>(null)
  const last = messages[messages.length - 1]

  // 流式输出时内容一直在变，靠最后一条内容触发滚动到底
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length, last?.content])

  // 软键盘弹起 / 窗口尺寸变化时，保持最新消息贴在输入框上方
  useEffect(() => {
    const scrollToBottom = () => bottomRef.current?.scrollIntoView({ block: 'end' })
    const vv = window.visualViewport
    vv?.addEventListener('resize', scrollToBottom)
    window.addEventListener('resize', scrollToBottom)
    return () => {
      vv?.removeEventListener('resize', scrollToBottom)
      window.removeEventListener('resize', scrollToBottom)
    }
  }, [])

  if (messages.length === 0) {
    return (
      <div className="message-list">
        <div className="welcome">
          <h1>AI 对话助手</h1>
          <p>
            基于智谱 GLM-4-Flash，支持流式输出、Markdown
            渲染、代码高亮与一键复制、多会话与本地保存。
          </p>
          <div className="welcome-tips">
            <span>试试问：帮我用 React 写一个防抖 Hook</span>
            <span>或者：把这段话翻译成英文并解释语法</span>
            <span>或者：总结一下 SSE 和 WebSocket 的区别</span>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="message-list">
      {messages.map((msg) => (
        <div key={msg.id} className={`message ${msg.role}`}>
          <div className="avatar">{msg.role === 'user' ? '我' : 'AI'}</div>
          <div className="message-body">
            <div className="msg-time">{msg.createdAt ? formatFullTime(msg.createdAt) : ''}</div>
            <div className="bubble">
              {msg.role === 'user' ? (
                <div className="plain">{msg.content}</div>
              ) : msg.content ? (
                <MarkdownContent content={msg.content} />
              ) : (
                <div className="typing" aria-label="正在生成">
                  <span />
                  <span />
                  <span />
                </div>
              )}
            </div>
          </div>
        </div>
      ))}
      <div ref={bottomRef} />
    </div>
  )
}
