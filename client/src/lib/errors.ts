import { ChatError } from '../api/chat'
import type { ChatErrorCode } from '../api/chat'

export interface ErrorInfo {
  code: ChatErrorCode
  title: string
  message: string
  /** 是否展示「重试」按钮（用户主动停止不提示、不可重试） */
  retryable: boolean
}

const PRESETS: Record<
  Exclude<ChatErrorCode, 'aborted' | 'unknown' | 'server'>,
  { title: string; message: string }
> = {
  timeout: {
    title: '请求超时',
    message: '超过 20 秒没有收到响应，可能是网络较慢或模型繁忙，请点击重试。',
  },
  auth: {
    title: 'API Key 无效或已过期',
    message: '请检查 server/index.js 里的 ZHIPU_API_KEY 是否正确，或到智谱控制台确认 Key 状态。',
  },
  network: {
    title: '网络连接失败',
    message: '无法连接到服务器，请检查网络，并确认后端服务（4000 端口）正在运行。',
  },
  rate_limit: {
    title: '请求过于频繁或额度不足',
    message: '请稍等片刻再重试，或检查智谱账号的余额与并发限制。',
  },
  empty: {
    title: '没有收到有效回复',
    message: '连接可能已中断，请点击重试。',
  },
}

/** 把任意异常转换成界面上展示的提示信息 */
export function describeError(err: unknown): ErrorInfo {
  if (err instanceof ChatError) {
    if (err.code === 'aborted') {
      return { code: 'aborted', title: '', message: '', retryable: false }
    }
    if (err.code === 'server') {
      return {
        code: 'server',
        title: '模型服务异常',
        message: err.message || '模型服务暂时不可用，请稍后重试。',
        retryable: true,
      }
    }
    if (err.code === 'unknown') {
      return {
        code: 'unknown',
        title: '请求失败',
        message: err.message || '发生未知错误，请重试。',
        retryable: true,
      }
    }
    return { code: err.code, ...PRESETS[err.code], retryable: true }
  }

  const message = err instanceof Error ? err.message : String(err)
  return {
    code: 'unknown',
    title: '请求失败',
    message: message || '发生未知错误，请重试。',
    retryable: true,
  }
}
