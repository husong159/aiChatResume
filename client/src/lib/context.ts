import type { ChatPayload } from '../api/chat'

export const MAX_CONTEXT_ROUNDS = 10

/**
 * 只保留最近 maxRounds 轮对话（一轮 = 一条 user 消息 + 它后面直到下一条 user 之前的 assistant 回复）。
 * 前端先截断一次，减小请求体和发送内容；后端 server/context.js 也会再截断一次兜底。
 */
export function trimToRecentRounds(
  messages: ChatPayload[],
  maxRounds = MAX_CONTEXT_ROUNDS,
): ChatPayload[] {
  const valid = messages.filter(
    (m) => typeof m.content === 'string' && (m.role !== 'assistant' || m.content.trim() !== ''),
  )

  const userIndexes: number[] = []
  valid.forEach((m, i) => {
    if (m.role === 'user') userIndexes.push(i)
  })
  if (userIndexes.length === 0) return valid

  const limit =
    Number.isFinite(maxRounds) && maxRounds > 0 ? Math.floor(maxRounds) : MAX_CONTEXT_ROUNDS
  const startIndex = userIndexes[Math.max(0, userIndexes.length - limit)]
  return valid.slice(startIndex)
}
