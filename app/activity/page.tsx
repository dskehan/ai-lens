'use client'

import useSWR from 'swr'
import { TopBar } from '@/components/layout/top-bar'
import { ActivityHeatmap } from '@/components/overview/activity-heatmap'
import { PeakHoursChart } from '@/components/overview/peak-hours-chart'
import { DayOfWeekChart } from '@/components/activity/day-of-week-chart'
import { StreakCard } from '@/components/activity/streak-card'
import type { DailyActivity } from '@/types/ai-lens'

const fetcher = (url: string) =>
  fetch(url).then(r => { if (!r.ok) throw new Error(`API error ${r.status}`); return r.json() })

interface ActivityData {
  dailyActivity: DailyActivity[]
  hourCounts: Record<string, number>
  dayOfWeekCounts: Array<{ day: string; count: number }>
  currentStreak: number
  longestStreak: number
  mostActiveDay: string
  mostActiveDayMsgs: number
  totalActiveDays: number
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border border-border rounded bg-card p-4">
      <h2 className="text-[13px] font-bold text-muted-foreground uppercase tracking-widest mb-3">{title}</h2>
      {children}
    </div>
  )
}

export default function ActivityPage() {
  const { data, error, isLoading } = useSWR<ActivityData>('/api/activity', fetcher, { refreshInterval: 5_000 })

  return (
    <div className="flex flex-col min-h-screen">
      <TopBar title="ai-analytics · activity" subtitle="patterns, streaks, peak hours" />
      <div className="p-6 space-y-6">
        {error && <p className="text-[#f87171] text-sm font-mono">Error: {String(error)}</p>}
        {isLoading && (
          <div className="space-y-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-40 bg-muted rounded animate-pulse" />
            ))}
          </div>
        )}
        {data && (
          <>
            {/* Streaks & highlights */}
            <Card title="Streaks & Highlights">
              <StreakCard
                current={data.currentStreak}
                longest={data.longestStreak}
                totalActiveDays={data.totalActiveDays}
                mostActiveDay={data.mostActiveDay}
                mostActiveDayMsgs={data.mostActiveDayMsgs}
              />
            </Card>

            {/* Activity calendar heatmap */}
            <Card title="Activity Calendar">
              <ActivityHeatmap data={data.dailyActivity} />
            </Card>

            {/* Peak hours + Day of week */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card title="Peak Hours">
                <PeakHoursChart hourCounts={data.hourCounts} />
              </Card>
              <Card title="Day of Week Patterns">
                <DayOfWeekChart data={data.dayOfWeekCounts} />
              </Card>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
