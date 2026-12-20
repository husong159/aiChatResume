// Vercel Serverless Function：GET /api/models
const { getConfig } = require('../server/core')

module.exports = (_req, res) => {
  res.statusCode = 200
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify({ models: getConfig().models }))
}
