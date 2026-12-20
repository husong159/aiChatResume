const path = require('node:path')
const express = require('express')
const cors = require('cors')
const { getConfig, proxyChatStream } = require('./core')

// 本地开发从项目根目录 .env 读取环境变量（Node 20.12+ 内置能力，无需 dotenv）；
// 没有 .env 文件时忽略，直接使用系统环境变量
try {
  process.loadEnvFile(path.join(__dirname, '..', '.env'))
} catch {
  // ignore
}

const app = express()
const PORT = Number(process.env.PORT) || 4000
const config = getConfig()

app.use(cors())
app.use(express.json({ limit: '2mb' }))

app.get('/api/models', (_req, res) => {
  res.json({ models: config.models })
})

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, model: config.defaultModel })
})

app.post('/api/chat/stream', async (req, res) => {
  const { messages, model } = req.body || {}

  if (!messages || !Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: 'messages 不能为空' })
  }

  await proxyChatStream({ res, messages, model, config })
})

app.listen(PORT, () => {
  console.log(`AI 代理已启动：http://localhost:${PORT}`)
  console.log(`健康检查：http://localhost:${PORT}/api/health`)
})
