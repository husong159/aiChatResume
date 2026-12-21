// Netlify Function v2：GET /api/health
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { getConfig } = require('../../server/core.js')

export const config = { path: '/api/health' }

export default async () => {
  return new Response(JSON.stringify({ ok: true, model: getConfig().defaultModel }), {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  })
}
