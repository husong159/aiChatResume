// Netlify Function v2：GET /api/models
// 与本地 server/index.js、Vercel api/models.js 共用 server/core.js 的配置读取逻辑
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { getConfig } = require('../../server/core.js')

export const config = { path: '/api/models' }

export default async () => {
  return new Response(JSON.stringify({ models: getConfig().models }), {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  })
}
