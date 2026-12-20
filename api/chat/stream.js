// Vercel Serverless Function：POST /api/chat/stream
// 与本地 server/index.js 共用 server/core.js 的转发 / 超时 / 错误分类 / 上下文裁剪逻辑
const { getConfig, proxyChatStream } = require('../../server/core')

/** Vercel 一般会自动把 JSON body 解析到 req.body，这里兼容未解析的情况 */
async function readJsonBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      try {
        return JSON.parse(req.body)
      } catch {
        return null
      }
    }
    return req.body
  }

  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const raw = Buffer.concat(chunks).toString('utf8')
  if (!raw) return {}
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(payload))
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method Not Allowed' })
    return
  }

  const body = await readJsonBody(req)
  const messages = body && body.messages

  if (!messages || !Array.isArray(messages) || messages.length === 0) {
    sendJson(res, 400, { error: 'messages 不能为空' })
    return
  }

  await proxyChatStream({ res, messages, model: body.model, config: getConfig() })
}
