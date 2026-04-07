import { NextResponse } from 'next/server'
import { getAllSessions } from '@/lib/unified-reader'
import type { SessionMeta, DailyActivity } from '@/types/ai-lens'

export const dynamic = 'force-dynamic'

function computeDailyActivity(sessions: SessionMeta[]): Map<string, DailyActivity> {
  const byDate = new Map<string, DailyActivity>()
  for (const s of sessions) {
    const date = s.start_time.slice(0, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue
    const existing = byDate.get(date) ?? { date, messageCount: 0, sessionCount: 0, toolCallCount: 0 }
    existing.messageCount += (s.user_message_count ?? 0) + (s.assistant_message_count ?? 0)
    existing.sessionCount += 1
    existing.toolCallCount += Object.values(s.tool_counts ?? {}).reduce((a, b) => a + b, 0)
    byDate.set(date, existing)
  }
  return byDate
}

function computeStreaks(dates: Set<string>): { current: number; longest: number } {
  const sorted = [...dates].sort()
  if (sorted.length === 0) return { current: 0, longest: 0 }

  let longest = 1
  let streak = 1
  for (let i = 1; i < sorted.length; i++) {
    const prev = new Date(sorted[i - 1])
    const curr = new Date(sorted[i])
    const diff = (curr.getTime() - prev.getTime()) / 86_400_000
    if (diff === 1) {
      streak++
      if (streak > longest) longest = streak
    } else {
      streak = 1
    }
  }

  // Current streak (from today backwards)
  const today = new Date().toISOString().slice(0, 10)
  let current = 0
  const d = new Date(today)
  while (dates.has(d.toISOString().slice(0, 10))) {
    current++
    d.setDate(d.getDate() - 1)
  }

  return { current, longest }
}

export async function GET() {
  const sessions = await getAllSessions()

  // Daily activity map
  const dailyMap = computeDailyActivity(sessions)
  const dailyActivity = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date))

  // Active dates set for streaks
  const activeDates = new Set<string>(dailyMap.keys())
  const { current: currentStreak, longest: longestStreak } = computeStreaks(activeDates)

  // Hour counts (session starts per hour)
  const hourCounts: Record<string, number> = {}
  for (const s of sessions) {
    if (!s.start_time) continue
    const d = new Date(s.start_time)
    if (isNaN(d.getTime())) continue
    const h = String(d.getHours())
    hourCounts[h] = (hourCounts[h] ?? 0) + 1
  }

  // Day-of-week counts (sessions per day, 0=Sun..6=Sat)
  const dowArr: number[] = [0, 0, 0, 0, 0, 0, 0]
  for (const s of sessions) {
    if (!s.start_time) continue
    const d = new Date(s.start_time)
    if (isNaN(d.getTime())) continue
    dowArr[d.getDay()]++
  }
  const dayOfWeekCounts = dowArr.map((count, i) => ({
    day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][i],
    count,
  }))

  // Most active day
  let mostActiveDay = ''
  let mostActiveMsgs = 0
  for (const da of dailyActivity) {
    if (da.messageCount > mostActiveMsgs) {
      mostActiveMsgs = da.messageCount
      mostActiveDay = da.date
    }
  }

  return NextResponse.json({
    dailyActivity,
    hourCounts,
    dayOfWeekCounts,
    currentStreak,
    longestStreak,
    mostActiveDay,
    mostActiveDayMsgs: mostActiveMsgs,
    totalActiveDays: activeDates.size,
  })
}
