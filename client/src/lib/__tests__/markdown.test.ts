import { describe, expect, it } from 'vitest'
import { copyText, renderMarkdown } from '../markdown'

describe('renderMarkdown', () => {
  it('渲染基础 Markdown，并把单换行转成 <br>', () => {
    const html = renderMarkdown('## 标题\n\n第一行\n第二行 **加粗**')
    expect(html).toContain('<h2>标题</h2>')
    expect(html).toContain('<br>')
    expect(html).toContain('<strong>加粗</strong>')
  })

  it('代码块生成语言标签 + 复制按钮 + highlight.js 高亮', () => {
    const source = 'const a = 1'
    const html = renderMarkdown('```typescript\n' + source + '\n```')
    expect(html).toContain('class="code-block"')
    expect(html).toContain('<span class="code-lang">typescript</span>')
    expect(html).toContain('class="copy-btn"')
    expect(html).toContain('class="hljs language-typescript"')
    expect(html).toContain('hljs-keyword')
  })

  it('复制按钮的 data-code 解码后等于源代码', () => {
    const source = 'const a = 1\nconsole.log(a < 2 && "ok")'
    const html = renderMarkdown('```ts\n' + source + '\n```')
    const match = html.match(/data-code="([^"]+)"/)
    expect(match).not.toBeNull()
    expect(decodeURIComponent(match![1])).toBe(source)
  })

  it('未知语言退化为 plaintext 并转义 HTML 标签', () => {
    const html = renderMarkdown('```unknownlang\n<b>x</b>\n```')
    expect(html).toContain('<span class="code-lang">plaintext</span>')
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;')
    expect(html).not.toContain('<b>x</b>')
  })

  it('外链在新标签页打开且带安全属性', () => {
    const html = renderMarkdown('[官网](https://example.com)')
    expect(html).toContain('href="https://example.com"')
    expect(html).toContain('target="_blank"')
    expect(html).toContain('rel="noopener noreferrer"')
  })

  it('净化 XSS：移除 script / 事件属性 / javascript: 链接', () => {
    const html = renderMarkdown(
      '<img src=x onerror=alert(1)><script>alert(1)</script>\n\n[点我](javascript:alert(1))',
    )
    expect(html).not.toContain('<script')
    expect(html).not.toContain('onerror')
    expect(html).not.toContain('javascript:')
  })
})

describe('copyText', () => {
  it('剪贴板不可用且降级方案也不可用时返回 false 而不是抛错', async () => {
    await expect(copyText('hello')).resolves.toBe(false)
  })
})
