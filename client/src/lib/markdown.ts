import { Marked } from 'marked'
import hljs from 'highlight.js/lib/common'
import DOMPurify from 'dompurify'

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

// 使用独立的 Marked 实例，避免污染全局配置
const marked = new Marked({
  gfm: true,
  // 单换行也渲染为 <br>，更符合聊天场景的排版习惯
  breaks: true,
  renderer: {
    // 自定义代码块：语言标签 + 复制按钮 + highlight.js 高亮
    code({ text, lang }) {
      const validLang = !!lang && hljs.getLanguage(lang)
      const language = validLang ? lang : 'plaintext'
      const highlighted = validLang
        ? hljs.highlight(text, { language, ignoreIllegals: true }).value
        : escapeHtml(text)

      // 把源码 encode 后放进 data-code，点击复制时再 decode
      const encoded = encodeURIComponent(text)

      return (
        `<div class="code-block">` +
        `<div class="code-header">` +
        `<span class="code-lang">${escapeHtml(language)}</span>` +
        `<button type="button" class="copy-btn" data-code="${encoded}">复制</button>` +
        `</div>` +
        `<pre><code class="hljs language-${escapeHtml(language)}">${highlighted}</code></pre>` +
        `</div>\n`
      )
    },
    // 让回答里的外链在新标签页打开
    link({ href, title, tokens }) {
      const text = this.parser.parseInline(tokens)
      const titleAttr = title ? ` title="${escapeHtml(title)}"` : ''
      return `<a href="${escapeHtml(href ?? '')}"${titleAttr} target="_blank" rel="noopener noreferrer">${text}</a>`
    },
  },
})

/** Markdown -> 经过 XSS 净化的安全 HTML */
export function renderMarkdown(content: string): string {
  const raw = marked.parse(content, { async: false })
  return DOMPurify.sanitize(raw, { ADD_ATTR: ['target'] })
}

/** 复制文本到剪贴板，优先 Clipboard API，失败时降级为 execCommand */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // 继续走降级方案
  }

  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.top = '-9999px'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)
    return ok
  } catch {
    return false
  }
}
