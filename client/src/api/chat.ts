import type { Role } from '../types/chat'

/**
 * 后端代理地址：默认用同源相对路径 /api，开发环境由 Vite 代理转发到 4000，
 * 这样手机通过局域网 IP 访问时也能正常请求；部署时可被 .env 里的 VITE_API_BASE 覆盖
 */
const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? ''

export interface ChatPayload {
  role: Role
  content: string
}

export type ChatErrorCode =
  'timeout' | 'auth' | 'rate_limit' | 'network' | 'server' | 'empty' | 'aborted' | 'unknown'

/** 带错误分类的异常，上层据此展示不同提示并决定是否可重试 */
export class ChatError extends Error {
  code: ChatErrorCode

  constructor(code: ChatErrorCode, message: string) {
    super(message)
    this.name = 'ChatError'
    this.code = code
  }
}

interface StreamOptions {
  /** 模型名称 */
  model?: string
  /** 每收到一段增量就回调一次，参数是「截至目前的完整内容」 */
  onDelta: (fullText: string) => void
  signal?: AbortSignal
  /** 超过多久没收到任何新内容就判定为超时（毫秒），默认 20 秒 */
  idleTimeoutMs?: number
}

const DEFAULT_IDLE_TIMEOUT = 20_000

export async function getModels(): Promise<string[]> {
  try {
    const response = await fetch(`${API_BASE}/api/models`)
    if (!response.ok) return ['glm-4-flash']
    const data = await response.json()
    return data.models || ['glm-4-flash']
  } catch {
    // 后端没启动时不要让页面出现未捕获异常
    return ['glm-4-flash']
  }
}

function classifyMessage(message: string): ChatErrorCode {
  if (/timeout|超时/i.test(message)) return 'timeout'
  if (
    /401|403|authorization|api[\s_-]?key|invalid.*token|token.*(invalid|expired)|令牌|认证/i.test(
      message,
    )
  ) {
    return 'auth'
  }
  if (/429|rate.?limit|quota|额度|余额|频繁/i.test(message)) return 'rate_limit'
  return 'server'
}

function serverCodeToClient(code: string): ChatErrorCode {
  switch (code) {
    case 'TIMEOUT':
      return 'timeout'
    case 'AUTH':
      return 'auth'
    case 'RATE_LIMIT':
      return 'rate_limit'
    case 'NETWORK':
      return 'network'
    case 'UPSTREAM':
      return 'server'
    default:
      return 'unknown'
  }
}

function httpError(status: number, detail: string): ChatError {
  if (status === 401 || status === 403) return new ChatError('auth', 'API Key 无效或已过期')
  if (status === 429) return new ChatError('rate_limit', '请求过于频繁或额度不足')
  if (status >= 500) return new ChatError('server', `模型服务暂时不可用（HTTP ${status}）`)
  return new ChatError(
    'unknown',
    detail ? `请求失败（HTTP ${status}）：${detail.slice(0, 120)}` : `请求失败（HTTP ${status}）`,
  )
}

/**
 * 调后端 SSE 接口，边读边回调。
 * 返回值为最终完整文本；出错时抛出带 code 的 ChatError（超时 / 鉴权 / 网络 / 服务端 / 空回复）。
 */
export async function streamChat(
  messages: ChatPayload[],
  { model, onDelta, signal, idleTimeoutMs = DEFAULT_IDLE_TIMEOUT }: StreamOptions,
): Promise<string> {
  // 内部 controller 负责「空闲超时」中断，同时联动外部传入的停止信号
  const controller = new AbortController()
  let timedOut = false
  let timer: ReturnType<typeof setTimeout> | undefined

  const clearTimer = () => {
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
  }
  const resetTimer = () => {
    clearTimer()
    timer = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, idleTimeoutMs)
  }
  const onExternalAbort = () => controller.abort()
  if (signal) {
    if (signal.aborted) controller.abort()
    else signal.addEventListener('abort', onExternalAbort, { once: true })
  }

  const toChatError = (err: unknown): ChatError => {
    if (err instanceof ChatError) return err
    if (timedOut) return new ChatError('timeout', '请求超时')
    if (signal?.aborted) return new ChatError('aborted', '已停止生成')
    // 浏览器层面 fetch 失败（断网、后端没启动、连接中断）统一按网络错误处理
    const detail = err instanceof Error ? err.message : ''
    return new ChatError('network', detail || '网络连接失败')
  }

  resetTimer()
  try {
    let response: Response
    try {
      response = await fetch(`${API_BASE}/api/chat/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages, model }),
        signal: controller.signal,
      })
    } catch (err) {
      throw toChatError(err)
    }

    if (!response.ok || !response.body) {
      const detail = await response.text().catch(() => '')
      throw httpError(response.status, detail)
    }

    const reader = response.body.getReader()
    const decoder = new TextDecoder('utf-8')
    let buffer = ''
    let fullText = ''

    while (true) {
      let chunk: ReadableStreamReadResult<Uint8Array>
      try {
        chunk = await reader.read()
      } catch (err) {
        throw toChatError(err)
      }

      const { value, done } = chunk
      if (done) break

      // 收到数据就重置空闲计时器，长回答不会误判超时
      resetTimer()
      buffer += decoder.decode(value, { stream: true })

      // 一个 chunk 可能只切到半行，最后一行留到下一轮再拼
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''

      for (const raw of lines) {
        const line = raw.trim()
        if (!line.startsWith('data:')) continue

        const payload = line.slice(5).trim()
        if (payload === '[DONE]') continue

        let parsed: { content?: string; error?: string; code?: string }
        try {
          parsed = JSON.parse(payload)
        } catch {
          continue
        }

        if (parsed.error) {
          const code = parsed.code ? serverCodeToClient(parsed.code) : classifyMessage(parsed.error)
          await reader.cancel().catch(() => {})
          throw new ChatError(code, parsed.error)
        }

        if (parsed.content) {
          fullText += parsed.content
          onDelta(fullText)
        }
      }
    }

    if (!fullText) {
      throw new ChatError('empty', '没有收到任何回复内容')
    }

    return fullText
  } catch (err) {
    throw toChatError(err)
  } finally {
    clearTimer()
    signal?.removeEventListener('abort', onExternalAbort)
  }
}
