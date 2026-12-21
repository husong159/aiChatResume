// Netlify Function v2：POST /api/chat/stream（SSE 流式转发）
// 复用 server/core.js 的转发 / 超时 / 错误分类 / 上下文裁剪逻辑。
// server/core.js 是 Node 风格的 (res.write / res.end / res.on('close'))，
// 这里把 Node 的 res 接口适配到 Web ReadableStream，再交给 Netlify 流式返回。
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { getConfig, proxyChatStream } = require('../../server/core.js')

export const config = { path: '/api/chat/stream' }

function json(status, payload) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  })
}

export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'Method Not Allowed' })

  let body = null
  try {
    body = await req.json()
  } catch {
    body = null
  }
  const messages = body && body.messages
  if (!messages || !Array.isArray(messages) || messages.length === 0) {
    return json(400, { error: 'messages 不能为空' })
  }

  const encoder = new TextEncoder()
  const closeListeners = []
  let closed = false

  const stream = new ReadableStream({
    start(controller) {
      // 适配 server/core.js 依赖的 Node res 接口
      const res = {
        writableEnded: false,
        headersSent: true,
        setHeader() {},
        flushHeaders() {},
        write(chunk) {
          if (res.writableEnded || closed) return true
          controller.enqueue(encoder.encode(chunk))
          return true
        },
        end() {
          if (res.writableEnded) return
          res.writableEnded = true
          if (!closed) {
            closed = true
            controller.close()
          }
        },
        on(event, cb) {
          if (event === 'close') closeListeners.push(cb)
        },
      }

      proxyChatStream({ res, messages, model: body.model, config: getConfig() }).catch((err) => {
        console.error('[chat-stream] unexpected error', err)
        if (res.writableEnded) return
        res.write(
          `data: ${JSON.stringify({ error: '服务端异常，请稍后重试', code: 'UNKNOWN' })}\n\n`,
        )
        res.end()
      })
    },
    cancel() {
      // 客户端中断（点停止 / 关页面）时通知 core 掐断上游请求
      closed = true
      for (const cb of closeListeners) {
        try {
          cb()
        } catch {
          // ignore
        }
      }
    },
  })

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
    },
  })
}
