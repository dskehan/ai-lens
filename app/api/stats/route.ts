import { NextResponse } from 'next/server'
import { getAllSessions, estimateCost, getTotalStorageBytes } from '@/lib/unified-reader'
import { getPricing } from '@/lib/pricing'
import type { DailyActivity, SessionMeta, ModelUsage } from '@/types/ai-lens'

export const dynamic = 'force-dynamic'

function computeDailyActivityFromSessions(sessions: SessionMeta[]): DailyActivity[] {
  const byDate = new Map<string, { messages: number; sessions: number; tools: number }>()
  for (const s of sessions) {
    const date = s.start_time.slice(0, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue
    const existing = byDate.get(date) ?? { messages: 0, sessions: 0, tools: 0 }
    existing.messages += (s.user_message_count ?? 0) + (s.assistant_message_count ?? 0)
    existing.sessions += 1
    existing.tools += Object.values(s.tool_counts ?? {}).reduce((a, b) => a + b, 0)
    byDate.set(date, existing)
  }
  return Array.from(byDate.entries())
    .map(([date, { messages, sessions: count, tools }]) => ({
      date,
      messageCount: messages,
      sessionCount: count,
      toolCallCount: tools,
    }))
    .sort((a, b) => a.date.localeCompare(b.date))
}

export async function GET() {
  const [sessions, storage] = await Promise.all([
    getAllSessions(),
    getTotalStorageBytes(),
  ])
  const storageBytes = storage.total

  const dailyActivity = computeDailyActivityFromSessions(sessions)

  // Build model usage map with per-session cost (handles mixed pricing)
  const modelUsageMap = new Map<string, ModelUsage>()
  for (const s of sessions) {
    const model = s.model ?? (s.session_source === 'claude-code' ? 'claude-opus-4-6' : 'unknown')
    const existing = modelUsageMap.get(model) ?? {
      inputTokens: 0, outputTokens: 0, cachedInputTokens: 0,
      reasoningOutputTokens: 0, costUSD: 0,
    }
    existing.inputTokens += s.input_tokens
    existing.outputTokens += s.output_tokens
    existing.cachedInputTokens += s.cached_input_tokens
    existing.reasoningOutputTokens += s.reasoning_output_tokens
    existing.costUSD += estimateCost(s)
    modelUsageMap.set(model, existing)
  }

  let totalCost = 0
  let totalCacheSavings = 0
  const modelUsage: Record<string, ModelUsage> = {}
  for (const [model, usage] of modelUsageMap) {
    const cost = usage.costUSD
    usage.costUSD = cost
    totalCost += cost
    const p = getPricing(model)
    totalCacheSavings += usage.cachedInputTokens * (p.input - p.cachedInput)
    modelUsage[model] = usage
  }

  // Totals
  let totalInputTokens = 0, totalOutputTokens = 0
  let totalCachedTokens = 0, totalReasoningTokens = 0
  for (const usage of Object.values(modelUsage)) {
    totalInputTokens += usage.inputTokens
    totalOutputTokens += usage.outputTokens
    totalCachedTokens += usage.cachedInputTokens
    totalReasoningTokens += usage.reasoningOutputTokens
  }
  const totalTokens = totalInputTokens + totalOutputTokens

  let totalToolCalls = 0
  for (const s of sessions) {
    for (const count of Object.values(s.tool_counts ?? {})) totalToolCalls += count
  }

  // Hour counts
  const hourCounts: Record<string, number> = {}
  for (const s of sessions) {
    const h = new Date(s.start_time).getHours().toString()
    hourCounts[h] = (hourCounts[h] ?? 0) + 1
  }

  const activeDays = dailyActivity.filter(d => d.sessionCount > 0).length
  const avgSessionMinutes = sessions.length > 0
    ? sessions.reduce((sum, s) => sum + (s.duration_minutes ?? 0), 0) / sessions.length
    : 0

  const now = new Date()
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const weekStart = new Date(now)
  weekStart.setDate(now.getDate() - 7)
  const sessionsThisMonth = sessions.filter(s => new Date(s.start_time) >= monthStart).length
  const sessionsThisWeek = sessions.filter(s => new Date(s.start_time) >= weekStart).length

  return NextResponse.json({
    stats: {
      dailyActivity,
      modelUsage,
      hourCounts,
      totalSessions: sessions.length,
      totalMessages: sessions.reduce((s, m) => s + (m.user_message_count ?? 0) + (m.assistant_message_count ?? 0), 0),
    },
    computed: {
      totalCost,
      totalCacheSavings,
      totalTokens,
      totalInputTokens,
      totalOutputTokens,
      totalCacheReadTokens: totalCachedTokens,
      totalCacheWriteTokens: totalReasoningTokens,
      totalReasoningTokens,
      totalToolCalls,
      activeDays,
      avgSessionMinutes,
      sessionsThisMonth,
      sessionsThisWeek,
      storageBytes,
      sessionCount: sessions.length,
    },
  })
}
