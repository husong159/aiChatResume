const { trimToRecentRounds } = require('./context')

const API_URL = 'https://open.bigmodel.cn/api/paas/v4/chat/completions'
const DEFAULT_MODELS = 'glm-4-flash,glm-4-air,glm-4-zero'
const TIME_ZONE = 'Asia/Shanghai'
const CONNECT_TIMEOUT_MS = 25000

/**
 * 从环境变量读取配置。
 * 本地由 server/index.js 启动时读取根目录 .env，线上（Vercel）由平台注入环境变量。
 */
function getConfig(env = process.env) {
  const models = (env.MODELS || DEFAULT_MODELS)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

  return {
    apiKey: env.ZHIPU_API_KEY || '',
    apiUrl: env.ZHIPU_API_URL || API_URL,
    models: models.length > 0 ? models : ['glm-4-flash'],
    defaultModel: env.MODEL || models[0] || 'glm-4-flash',
    maxContextRounds: Number(env.MAX_CONTEXT_ROUNDS) || 10,
    timeZone: TIME_ZONE,
  }
}

/**
 * 模型自己没有时钟，问「今天几号」它会说无法获取实时信息。
 * 所以在每次请求最前面补一条 system 消息，把服务端当前时间告诉它。
 */
function buildSystemMessage(now = new Date(), timeZone = TIME_ZONE) {
  const text = now.toLocaleString('zh-CN', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'long',
    hour: '2-digit',
    minute: '2-digit',
  })
  return {
    role: 'system',
    content:
      `你是一个中文 AI 助手，回答简洁、准确。` +
      `当前时间是 ${text}（${timeZone}，UTC+8）。` +
      `当用户问「今天几号 / 今天星期几 / 现在几点」这类问题时，` +
      `直接使用上面给出的日期和星期，不要自己推算，也不要说无法获取实时信息。`,
  }
}

/**
 * 组装发给上游的 messages：
 * - 前端自己传了 system 就不重复注入，否则补一条带当前时间的 system；
 * - 只把最近 maxRounds 轮对话转发给模型，控制 token 消耗。
 */
function buildPayloadMessages(messages, maxRounds, now = new Date()) {
  const hasSystem = messages[0]?.role === 'system'
  const historyMessages = hasSystem ? messages.slice(1) : messages
  const trimmedHistory = trimToRecentRounds(historyMessages, maxRounds)
  return hasSystem ? [messages[0], ...trimmedHistory] : [buildSystemMessage(now), ...trimmedHistory]
}

function sendSse(res, payload) {
  res.write(`data: ${JSON.stringify(payload)}\n\n`)
}

/**
 * 把一次聊天请求以 SSE 流式转发给前端。
 * res 是 Node 的响应对象：本地 Express 与 Vercel Serverless Function 共用同一套逻辑。
 */
async function proxyChatStream({ res, messages, model, config = getConfig(), now = new Date() }) {
  const selectedModel = model || config.defaultModel

  // 以 SSE 的形式把上游的流一点点吐给前端
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
  res.setHeader('Cache-Control', 'no-cache, no-transform')
  res.setHeader('Connection', 'keep-alive')
  if (typeof res.flushHeaders === 'function') res.flushHeaders()

  if (!config.apiKey) {
    sendSse(res, { error: '服务端未配置 ZHIPU_API_KEY 环境变量', code: 'AUTH' })
    res.end()
    return
  }

  const payloadMessages = buildPayloadMessages(messages, config.maxContextRounds, now)

  const controller = new AbortController()
  // 连接上游超时（25 秒没拿到响应头就中断，避免请求一直挂着前端却无任何反馈）
  let timedOut = false
  const connectTimer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, CONNECT_TIMEOUT_MS)

  // 前端断开（用户点停止 / 关页面）时同步掐断上游请求，避免白烧 token
  res.on('close', () => {
    if (!res.writableEnded) controller.abort()
  })

  try {
    const upstream = await fetch(config.apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({ model: selectedModel, stream: true, messages: payloadMessages }),
      signal: controller.signal,
    })
    clearTimeout(connectTimer)

    if (!upstream.ok || !upstream.body) {
      const detail = await upstream.text().catch(() => '')
      console.error(`[upstream ${upstream.status}] ${detail.slice(0, 300)}`)

      // 把上游错误翻译成前端能识别的错误码
      let code = 'UPSTREAM'
      let message = `模型服务返回异常（HTTP ${upstream.status}），请稍后重试`
      if (upstream.status === 401 || upstream.status === 403) {
        code = 'AUTH'
        message = 'API Key 无效或已过期，请检查服务端的 ZHIPU_API_KEY'
      } else if (upstream.status === 429) {
        code = 'RATE_LIMIT'
        message = '请求过于频繁或额度不足，请稍后重试'
      } else if (upstream.status >= 500) {
        message = `模型服务暂时不可用（HTTP ${upstream.status}），请稍后重试`
      }

      sendSse(res, { error: message, code })
      return res.end()
    }

    const reader = upstream.body.getReader()
    const decoder = new TextDecoder('utf-8')
    let buffer = ''

    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })

      // SSE 按行组织，一个 chunk 可能只给到半行，所以留下最后一行等下次拼
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''

      for (const raw of lines) {
        const line = raw.trim()
        if (!line.startsWith('data:')) continue

        const payload = line.slice(5).trim()
        if (payload === '[DONE]') continue

        try {
          const parsed = JSON.parse(payload)
          const delta = parsed.choices?.[0]?.delta?.content
          if (delta) sendSse(res, { content: delta })
        } catch {
          // 忽略心跳等无法解析的行
        }
      }
    }

    res.write('data: [DONE]\n\n')
    res.end()
  } catch (err) {
    clearTimeout(connectTimer)

    // 用户主动断开 / 停止：静默结束即可
    if (err.name === 'AbortError' && !timedOut) {
      return res.end()
    }

    // 响应已经开始（或已结束）时不能再写 SSE，避免二次报错
    if (res.writableEnded) return

    if (timedOut) {
      console.error('[upstream timeout] 连接模型服务超时')
      sendSse(res, { error: '连接模型服务超时，请稍后重试', code: 'TIMEOUT' })
    } else {
      console.error('[upstream network error]', err)
      sendSse(res, {
        error: `无法连接模型服务：${err.message || '网络错误'}`,
        code: 'NETWORK',
      })
    }
    res.end()
  }
}

module.exports = {
  getConfig,
  buildSystemMessage,
  buildPayloadMessages,
  proxyChatStream,
  API_URL,
  TIME_ZONE,
  CONNECT_TIMEOUT_MS,
}
