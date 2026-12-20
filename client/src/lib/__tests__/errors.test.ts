import { describe, expect, it } from 'vitest'
import { ChatError } from '../../api/chat'
import { describeError } from '../errors'

describe('describeError', () => {
  it('timeout / auth / rate_limit / network / empty 映射为预设中文提示且可重试', () => {
    expect(describeError(new ChatError('timeout', 'x'))).toMatchObject({
      code: 'timeout',
      title: '请求超时',
      retryable: true,
    })
    expect(describeError(new ChatError('auth', 'x')).title).toBe('API Key 无效或已过期')
    expect(describeError(new ChatError('rate_limit', 'x')).title).toBe('请求过于频繁或额度不足')
    expect(describeError(new ChatError('network', 'x')).title).toBe('网络连接失败')
    expect(describeError(new ChatError('empty', 'x')).title).toBe('没有收到有效回复')
  })

  it('用户主动停止（aborted）不展示提示也不可重试', () => {
    expect(describeError(new ChatError('aborted', '已停止生成'))).toEqual({
      code: 'aborted',
      title: '',
      message: '',
      retryable: false,
    })
  })

  it('server / unknown 使用异常自带的信息，缺省时给兜底文案', () => {
    expect(describeError(new ChatError('server', '模型服务暂时不可用（HTTP 500）'))).toEqual({
      code: 'server',
      title: '模型服务异常',
      message: '模型服务暂时不可用（HTTP 500）',
      retryable: true,
    })
    expect(describeError(new ChatError('unknown', ''))).toMatchObject({
      code: 'unknown',
      title: '请求失败',
      retryable: true,
    })
  })

  it('普通 Error 与非 Error 值统一按 unknown 处理', () => {
    expect(describeError(new Error('boom'))).toMatchObject({
      code: 'unknown',
      message: 'boom',
      retryable: true,
    })
    expect(describeError('字符串错误').message).toBe('字符串错误')
  })
})
