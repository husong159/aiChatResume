import type { Session } from '../types/chat'

function pad(n: number) {
  return String(n).padStart(2, '0')
}

function formatDateTime(ts: number) {
  const d = new Date(ts)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** 清理文件名中的非法字符（Windows 不允许 \ / : * ? " < > |） */
function sanitizeFileName(name: string) {
  const cleaned = (name || '新对话')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 50)
  return cleaned || '新对话'
}

/** 把会话导出为 Markdown 文本（AI 回复里的 Markdown 原样保留） */
export function buildSessionMarkdown(session: Session): string {
  const title = session.title || '新对话'
  const lines: string[] = [
    `# ${title}`,
    '',
    `> 导出时间：${formatDateTime(Date.now())} · 共 ${session.messages.length} 条消息`,
    '',
  ]

  for (const msg of session.messages) {
    if (!msg.content.trim()) continue
    const speaker = msg.role === 'user' ? '我' : 'AI'
    lines.push(
      '---',
      '',
      `**${speaker}**（${formatDateTime(msg.createdAt)}）`,
      '',
      msg.content.trim(),
      '',
    )
  }

  return lines.join('\n')
}

/** 触发浏览器下载当前会话的 Markdown 文件 */
export function downloadSession(session: Session) {
  const markdown = buildSessionMarkdown(session)
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)

  const d = new Date()
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`
  const filename = `${sanitizeFileName(session.title)}-${stamp}.md`

  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  // 延迟释放，兼容部分浏览器的异步下载
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
