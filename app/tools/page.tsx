'use client'

import useSWR from 'swr'
import { TopBar } from '@/components/layout/top-bar'
import { ToolRankingChart } from '@/components/tools/tool-ranking-chart'
import { McpServerPanel } from '@/components/tools/mcp-server-panel'
import { FeatureAdoptionTable } from '@/components/tools/feature-adoption-table'
import { VersionHistoryTable } from '@/components/tools/version-history-table'
import { CATEGORY_COLORS, CATEGORY_LABELS } from '@/lib/tool-categories'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import type { ToolsAnalytics } from '@/types/ai-lens'

const fetcher = (url: string) =>
  fetch(url).then(r => { if (!r.ok) throw new Error(`API error ${r.status}`); return r.json() })

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border border-border rounded bg-card p-4">
      <h2 className="text-[13px] font-bold text-muted-foreground uppercase tracking-widest mb-3">{title}</h2>
      {children}
    </div>
  )
}

export default function ToolsPage() {
  const { data, error, isLoading } = useSWR<ToolsAnalytics>('/api/tools', fetcher, { refreshInterval: 5_000 })

  const totalSessions = (() => {
    if (!data) return 0
    const entries = Object.values(data.feature_adoption)
    if (entries.length === 0) return 0
    // Derive total from the entry with the highest session count
    const best = entries.reduce((a, b) => a.sessions > b.sessions ? a : b)
    const pct = best.percentage / 100
    if (pct <= 0) return best.sessions
    return Math.round(best.sessions / pct)
  })()

  return (
    <div className="flex flex-col min-h-screen">
      <TopBar title="ai-analytics · tools" subtitle="every tool call, mcp server, and feature" />
      <div className="p-6 space-y-6">
        {error && <p className="text-[#f87171] text-sm font-mono">Error: {String(error)}</p>}
        {isLoading && (
          <div className="space-y-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-32 bg-muted rounded animate-pulse" />
            ))}
          </div>
        )}
        {data && (
          <>
            {/* Hero stats */}
            <div className="flex flex-wrap gap-6 py-3 border-b border-border text-[13px]">
              <span className="text-muted-foreground">
                total tool calls: <span className="text-[#d97706] font-bold text-lg">{data.total_tool_calls.toLocaleString()}</span>
              </span>
              <span className="text-border">·</span>
              <span className="text-muted-foreground">
                unique tools: <span className="text-foreground font-bold">{data.tools.length}</span>
              </span>
              <span className="text-border">·</span>
              <span className="text-muted-foreground">
                mcp servers: <span className="text-[#34d399] font-bold">{data.mcp_servers.length}</span>
              </span>
              <span className="text-border">·</span>
              <span className="text-muted-foreground">
                cli versions: <span className="text-foreground font-bold">{data.versions.length}</span>
              </span>
            </div>

            {/* Category legend */}
            <div className="flex flex-wrap gap-3 text-[12px]">
              {Object.entries(CATEGORY_COLORS).map(([cat, color]) => (
                <span key={cat} className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
                  <span className="text-muted-foreground">{CATEGORY_LABELS[cat as keyof typeof CATEGORY_LABELS]}</span>
                </span>
              ))}
            </div>

            {/* Tool ranking */}
            <Card title="Tool Usage — Ranked by Total Calls">
              <ToolRankingChart tools={data.tools} />
            </Card>

            {/* MCP server details */}
            {data.mcp_servers.length > 0 && (
              <Card title="MCP Server Details">
                <McpServerPanel servers={data.mcp_servers} />
              </Card>
            )}

            {/* Feature adoption */}
            <Card title="Feature Adoption">
              <FeatureAdoptionTable
                adoption={data.feature_adoption}
                totalSessions={Math.round(isFinite(totalSessions) ? totalSessions : 0)}
              />
            </Card>

            {/* Version history */}
            {data.versions.length > 0 && (
              <Card title="Codex CLI Version History">
                <VersionHistoryTable versions={data.versions} />
              </Card>
            )}

            {/* Git branch analytics */}
            {data.branches.length > 0 && (
              <Card title="Git Branch Analytics — Top 15 by Sessions">
                <ResponsiveContainer width="100%" height={Math.max(200, data.branches.length * 26)}>
                  <BarChart
                    data={data.branches}
                    layout="vertical"
                    margin={{ top: 0, right: 60, bottom: 0, left: 8 }}
                  >
                    <XAxis
                      type="number"
                      tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="branch"
                      tick={{ fontSize: 12, fill: 'var(--muted-foreground)', fontFamily: 'monospace' }}
                      tickLine={false}
                      axisLine={false}
                      width={140}
                    />
                    <Tooltip
                      contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 4, fontSize: 12 }}
                      formatter={(val: number | undefined) => [(val ?? 0) + ' sessions', 'sessions']}
                    />
                    <Bar dataKey="sessions" fill="#34d399cc" radius={[0, 3, 3, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Card>
            )}
          </>
        )}
      </div>
    </div>
  )
}
