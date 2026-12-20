const DEFAULT_MAX_ROUNDS = 10

/**
 * 只保留最近 maxRounds 轮对话。
 * 一轮 = 一条 user 消息 + 它后面直到下一条 user 之前的 assistant 回复。
 * 规则：
 * - 历史再长，发给模型的也只有最近 N 轮，控制 token 消耗；
 * - 过滤内容为空的 assistant 占位消息（例如被中断后留下的空气泡）；
 * - 返回的数组以第一条被保留的 user 消息开头，避免以 assistant 开头被模型拒收。
 */
function trimToRecentRounds(messages, maxRounds = DEFAULT_MAX_ROUNDS) {
  if (!Array.isArray(messages)) return []

  const valid = messages.filter(
    (m) =>
      m && typeof m.content === 'string' && (m.role !== 'assistant' || m.content.trim() !== ''),
  )

  const userIndexes = []
  valid.forEach((m, i) => {
    if (m.role === 'user') userIndexes.push(i)
  })
  if (userIndexes.length === 0) return valid

  const limit =
    Number.isFinite(maxRounds) && maxRounds > 0 ? Math.floor(maxRounds) : DEFAULT_MAX_ROUNDS
  const startIndex = userIndexes[Math.max(0, userIndexes.length - limit)]
  return valid.slice(startIndex)
}

module.exports = { trimToRecentRounds, DEFAULT_MAX_ROUNDS }
