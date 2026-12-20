// Vercel Serverless Function：GET /api/health
const { getConfig } = require('../server/core')

module.exports = (_req, res) => {
  const config = getConfig()
  res.statusCode = 200
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify({ ok: true, model: config.defaultModel }))
}
