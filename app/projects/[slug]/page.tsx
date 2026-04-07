'use client'

import { use } from 'react'
import useSWR from 'swr'
import Link from 'next/link'
import {
  LineChart, Line, BarChart, Bar,
  XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer,
} from 'recharts'
import { TopBar } from '@/components/layout/top-bar'
import {
  formatCost, formatDuration, formatRelativeDate, formatDateTime,
} from '@/lib/decode'
import { categorizeTool, CATEGORY_COLORS, toolDisplayName } from '@/lib/tool-categories'
import type { ProjectSummary, SessionEnriched } from '@/types/ai-lens'

const fetcher = (url: string) =>
  fetch(url).then(r => { if (!r.ok) throw new Error(`API error ${r.status}`); return r.json() })

interface ProjectDetailResponse {
  project_path: string
  display_name: string
  sessions: SessionEnriched[]
  tool_counts: Record<string, number>
  cost_by_session: { session_id: string; start_time: string; cost: number; messages: number }[]
  branches: { branch: string; turns: number }[]
}

function StatPill({ label, value }: { label: string; value: string }) {
  return (
    <span className="inline-flex items-baseline gap-1.5">
      <span className="text-[12px] text-muted-foreground font-mono">{label}:</span>
      <span className="text-[15px] font-bold tabular-nums font-mono text-foreground">{value}</span>
    </span>
  )
}

export default function ProjectDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params)
  const decodedSlug = decodeURIComponent(slug)

  const { data, error, isLoading } = useSWR<ProjectDetailResponse>(
    `/api/projects/${encodeURIComponent(decodedSlug)}`,
    fetcher,
    { refreshInterval: 5_000 }
  )

  if (error) {
    return (
      <div className="flex flex-col min-h-screen">
        <TopBar title="project detail" subtitle="error" />
        <div className="p-6 text-[#f87171] text-sm font-mono">
          Error: {String(error)}
        </div>
      </div>
    )
  }

  if (isLoading || !data) {
    return (
      <div className="flex flex-col min-h-screen">
        <TopBar title="project detail" subtitle="loading..." />
        <div className="p-6 space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-32 bg-muted rounded animate-pulse" />
          ))}
        </div>
      </div>
    )
  }

  const { sessions, tool_counts, cost_by_session, branches: branchData } = data

  // Top 10 tools
  const topTools = Object.entries(tool_counts ?? {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
  const maxToolCount = topTools[0]?.[1] ?? 1

  // Cost per session line chart data
  const costChartData = sessions
    .slice()
    .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime())
    .map((s, i) => ({
      index: i + 1,
      cost: s.estimated_cost,
      date: formatRelativeDate(s.start_time),
    }))

  // Branches bar chart
  const branchChartData = (branchData ?? []).map(b => ({
    branch: b.branch.length > 16 ? b.branch.slice(0, 16) + '...' : b.branch,
    turns: b.turns,
  }))

  // Derived stats
  const totalMessages = sessions.reduce((s, x) => s + x.user_message_count + x.assistant_message_count, 0)
  const totalCost = sessions.reduce((s, x) => s + x.estimated_cost, 0)
  const totalDuration = sessions.reduce((s, x) => s + x.duration_minutes, 0)
  const hasMcp = sessions.some(s => s.uses_mcp)
  const hasReasoning = sessions.some(s => s.has_reasoning)

  return (
    <div className="flex flex-col min-h-screen">
      <TopBar
        title={data.display_name}
        subtitle={`${sessions.length} sessions · ${formatCost(totalCost)}`}
      />

      {/* Stats row */}
      <div className="border-b border-border px-6 py-3 flex flex-wrap gap-6 items-center">
        <StatPill label="sessions" value={sessions.length.toLocaleString()} />
        <span className="text-border">|</span>
        <StatPill label="messages" value={totalMessages.toLocaleString()} />
        <span className="text-border">|</span>
        <StatPill label="cost" value={formatCost(totalCost)} />
        <span className="text-border">|</span>
        <StatPill label="duration" value={formatDuration(totalDuration)} />
        {hasMcp && (
          <>
            <span className="text-border">|</span>
            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium bg-blue-500/20 text-blue-400 border border-blue-500/30">mcp</span>
          </>
        )}
        {hasReasoning && (
          <>
            <span className="text-border">|</span>
            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">reasoning</span>
          </>
        )}
      </div>

      <div className="p-6 space-y-6">
        {/* Two-column grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left: Session list */}
          <div className="border border-border rounded-lg bg-card p-4">
            <h2 className="text-[12px] font-bold text-muted-foreground uppercase tracking-widest mb-3">Sessions</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] font-mono">
                <thead>
                  <tr className="border-b border-border">
                    <th className="py-2 text-left text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Date</th>
                    <th className="py-2 text-left text-[11px] font-bold text-muted-foreground uppercase tracking-wider">First prompt</th>
                    <th className="py-2 text-right text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Msgs</th>
                    <th className="py-2 text-right text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.map(session => (
                    <tr key={session.session_id} className="border-b border-border/30 hover:bg-muted/30 transition-colors">
                      <td className="py-2 text-muted-foreground/70 whitespace-nowrap pr-3">
                        <Link
                          href={`/sessions/${session.session_id}`}
                          className="hover:text-primary transition-colors"
                        >
                          {formatRelativeDate(session.start_time)}
                        </Link>
                      </td>
                      <td className="py-2 max-w-[200px] truncate text-foreground/80">
                        <Link
                          href={`/sessions/${session.session_id}`}
                          className="hover:text-primary transition-colors"
                        >
                          {session.first_prompt || '—'}
                        </Link>
                      </td>
                      <td className="py-2 text-right text-muted-foreground/70">
                        {(session.user_message_count + session.assistant_message_count).toLocaleString()}
                      </td>
                      <td className="py-2 text-right text-[#d97706] font-bold">
                        {formatCost(session.estimated_cost)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right: Top tools */}
          <div className="border border-border rounded-lg bg-card p-4">
            <h2 className="text-[12px] font-bold text-muted-foreground uppercase tracking-widest mb-3">Top Tools</h2>
            {topTools.length === 0 ? (
              <p className="text-muted-foreground text-sm">No tool data.</p>
            ) : (
              <div className="space-y-2">
                {topTools.map(([name, count]) => {
                  const cat = categorizeTool(name)
                  const color = CATEGORY_COLORS[cat]
                  const pct = (count / maxToolCount) * 100
                  return (
                    <div key={name} className="flex items-center gap-3">
                      <span className="text-[11px] font-mono text-muted-foreground/70 w-32 truncate shrink-0">
                        {toolDisplayName(name)}
                      </span>
                      <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${pct}%`, backgroundColor: color }}
                        />
                      </div>
                      <span className="text-[11px] font-mono text-muted-foreground/70 w-8 text-right shrink-0">
                        {count}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* Cost per session line chart */}
        {costChartData.length > 1 && (
          <div className="border border-border rounded-lg bg-card p-4">
            <h2 className="text-[12px] font-bold text-muted-foreground uppercase tracking-widest mb-3">Cost Per Session</h2>
            <ResponsiveContainer width="100%" height={180}>
              <LineChart data={costChartData} margin={{ top: 4, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis
                  dataKey="index"
                  tick={{ fontSize: 11, fontFamily: 'monospace', fill: 'hsl(var(--muted-foreground))' }}
                  label={{ value: 'session #', position: 'insideBottomRight', offset: -4, fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                />
                <YAxis
                  tickFormatter={v => formatCost(v as number)}
                  tick={{ fontSize: 11, fontFamily: 'monospace', fill: 'hsl(var(--muted-foreground))' }}
                  width={56}
                />
                <Tooltip
                  formatter={(v: number | undefined) => [formatCost(v ?? 0), 'cost']}
                  labelFormatter={l => `Session ${l}`}
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    border: '1px solid hsl(var(--border))',
                    borderRadius: '6px',
                    fontSize: '12px',
                    fontFamily: 'monospace',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="cost"
                  stroke="#d97706"
                  strokeWidth={2}
                  dot={{ r: 3, fill: '#d97706' }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Branches bar chart */}
        {branchChartData.length > 0 && (
          <div className="border border-border rounded-lg bg-card p-4">
            <h2 className="text-[12px] font-bold text-muted-foreground uppercase tracking-widest mb-3">Branches</h2>
            <ResponsiveContainer width="100%" height={Math.max(120, branchChartData.length * 32)}>
              <BarChart
                layout="vertical"
                data={branchChartData}
                margin={{ top: 4, right: 24, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fontSize: 11, fontFamily: 'monospace', fill: 'hsl(var(--muted-foreground))' }}
                />
                <YAxis
                  type="category"
                  dataKey="branch"
                  width={100}
                  tick={{ fontSize: 11, fontFamily: 'monospace', fill: 'hsl(var(--muted-foreground))' }}
                />
                <Tooltip
                  formatter={(v: number | undefined) => [v ?? 0, 'sessions']}
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    border: '1px solid hsl(var(--border))',
                    borderRadius: '6px',
                    fontSize: '12px',
                    fontFamily: 'monospace',
                  }}
                />
                <Bar dataKey="turns" fill="#60a5fa" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  )
}
