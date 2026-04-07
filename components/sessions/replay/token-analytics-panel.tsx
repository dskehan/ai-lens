'use client'

import { useMemo, useState } from 'react'
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts'
import { formatTokens, formatCost } from '@/lib/decode'
import { categorizeTool, parseMcpTool, isMcpTool, CATEGORY_LABELS } from '@/lib/tool-categories'
import type { ReplayTurn, CompactionEvent } from '@/types/ai-lens'

interface Props {
  turns: ReplayTurn[]
  compactions: CompactionEvent[]
}

const TOKEN_COLORS = {
  input:     '#60a5fa',
  output:    '#d97706',
  cached:    '#34d399',
  reasoning: '#a78bfa',
}

function toDatetimeLocal(iso: string): string {
  // Convert ISO string to value suitable for datetime-local input
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function TokenAnalyticsPanel({ turns, compactions }: Props) {
  // Determine full session time range from assistant turns
  const assistantTurns = useMemo(
    () => turns.filter(t => t.type === 'assistant'),
    [turns]
  )

  const sessionStart = useMemo(() => {
    if (assistantTurns.length === 0) return ''
    return toDatetimeLocal(assistantTurns[0].timestamp)
  }, [assistantTurns])

  const sessionEnd = useMemo(() => {
    if (assistantTurns.length === 0) return ''
    return toDatetimeLocal(assistantTurns[assistantTurns.length - 1].timestamp)
  }, [assistantTurns])

  const [fromDt, setFromDt] = useState<string>('')
  const [toDt, setToDt] = useState<string>('')

  // Effective from/to — fall back to session bounds when blank
  const effectiveFrom = fromDt || sessionStart
  const effectiveTo   = toDt   || sessionEnd

  const filteredTurns = useMemo(() => {
    if (!effectiveFrom && !effectiveTo) return assistantTurns
    const lo = effectiveFrom ? new Date(effectiveFrom).getTime() : NaN
    const hi = effectiveTo   ? new Date(effectiveTo).getTime()   : NaN
    if (isNaN(lo) && isNaN(hi)) return assistantTurns
    return assistantTurns.filter(t => {
      const ts = new Date(t.timestamp).getTime()
      if (isNaN(ts)) return true
      return (isNaN(lo) || ts >= lo) && (isNaN(hi) || ts <= hi)
    })
  }, [assistantTurns, effectiveFrom, effectiveTo])

  // ── Chart data: per-turn token stacks ────────────────────────────────────
  const tokenChartData = useMemo(() =>
    filteredTurns.map((t, i) => ({
      turn:      i + 1,
      input:     t.usage?.input_tokens              ?? 0,
      output:    t.usage?.output_tokens             ?? 0,
      cached:    t.usage?.cached_input_tokens       ?? 0,
      reasoning: t.usage?.reasoning_output_tokens   ?? 0,
    })),
    [filteredTurns]
  )

  // ── Context growth: input tokens over turns ───────────────────────────────
  const contextGrowthData = useMemo(() =>
    filteredTurns.map((t, i) => ({
      turn:  i + 1,
      input: t.usage?.input_tokens ?? 0,
    })),
    [filteredTurns]
  )

  // Compaction x-axis positions mapped into filtered turn indices
  const compactionMarkers = useMemo(() => {
    const markers: number[] = []
    filteredTurns.forEach((t, i) => {
      const ts = new Date(t.timestamp).getTime()
      for (const c of compactions) {
        const cts = new Date(c.timestamp).getTime()
        if (Math.abs(cts - ts) < 5000) markers.push(i + 1)
      }
    })
    return markers
  }, [filteredTurns, compactions])

  // ── Cost per turn chart ───────────────────────────────────────────────────
  const costChartData = useMemo(() =>
    filteredTurns.map((t, i) => ({
      turn: i + 1,
      cost: t.estimated_cost ?? 0,
    })),
    [filteredTurns]
  )

  // ── Cumulative cost over real time ────────────────────────────────────────
  const cumulativeCostData = useMemo(() => {
    const points: Array<{ time: string; timestamp: number; cost: number; label: string }> = []
    let cumCost = 0
    for (const t of filteredTurns) {
      cumCost += t.estimated_cost ?? 0
      const ts = new Date(t.timestamp).getTime()
      const d = new Date(t.timestamp)
      const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' ' +
        d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })
      points.push({ time: label, timestamp: ts, cost: cumCost, label })
    }
    return points
  }, [filteredTurns])

  // ── Tool breakdown ────────────────────────────────────────────────────────
  const toolBreakdown = useMemo(() => {
    const map = new Map<string, { calls: number; turnsUsed: Set<number> }>()
    filteredTurns.forEach((t, i) => {
      for (const tc of t.tool_calls ?? []) {
        const entry = map.get(tc.name) ?? { calls: 0, turnsUsed: new Set() }
        entry.calls++
        entry.turnsUsed.add(i + 1)
        map.set(tc.name, entry)
      }
    })
    return Array.from(map.entries())
      .map(([name, v]) => ({
        name,
        category: CATEGORY_LABELS[categorizeTool(name)],
        calls:    v.calls,
        turnsUsed: [...v.turnsUsed].sort((a, b) => a - b),
      }))
      .sort((a, b) => b.calls - a.calls)
  }, [filteredTurns])

  const regularTools = useMemo(() => toolBreakdown.filter(t => !isMcpTool(t.name)), [toolBreakdown])
  const mcpTools     = useMemo(() => toolBreakdown.filter(t =>  isMcpTool(t.name)), [toolBreakdown])

  // ── MCP server rollup ─────────────────────────────────────────────────────
  const mcpServers = useMemo(() => {
    const map = new Map<string, Map<string, number>>()
    for (const tool of mcpTools) {
      const parsed = parseMcpTool(tool.name)
      if (!parsed) continue
      const serverMap = map.get(parsed.server) ?? new Map()
      serverMap.set(parsed.tool, (serverMap.get(parsed.tool) ?? 0) + tool.calls)
      map.set(parsed.server, serverMap)
    }
    return Array.from(map.entries()).map(([server, tools]) => ({
      server,
      tools: Array.from(tools.entries()).map(([name, calls]) => ({ name, calls })),
      total: Array.from(tools.values()).reduce((a, b) => a + b, 0),
    }))
  }, [mcpTools])

  // ── Summary stats ─────────────────────────────────────────────────────────
  const summary = useMemo(() => {
    let input = 0, output = 0, cached = 0, reasoning = 0, cost = 0
    for (const t of filteredTurns) {
      input     += t.usage?.input_tokens            ?? 0
      output    += t.usage?.output_tokens           ?? 0
      cached    += t.usage?.cached_input_tokens     ?? 0
      reasoning += t.usage?.reasoning_output_tokens ?? 0
      cost      += t.estimated_cost                 ?? 0
    }
    const n = filteredTurns.length
    return {
      input, output, cached, reasoning,
      total:         input + output,
      cost,
      avgPerTurn:    n > 0 ? Math.round((input + output) / n) : 0,
      cacheHitRate:  input > 0 ? ((cached / input) * 100).toFixed(1) : '0',
    }
  }, [filteredTurns])

  if (assistantTurns.length === 0) return null

  return (
    <div className="border border-border rounded bg-card">
      {/* ── Time range filter ─────────────────────────────────────────── */}
      <div className="px-4 py-3 border-b border-border flex flex-wrap gap-4 items-center text-sm">
        <span className="text-muted-foreground font-medium">Filter range:</span>
        <label className="flex items-center gap-2 text-muted-foreground">
          From
          <input
            type="datetime-local"
            value={fromDt}
            onChange={e => setFromDt(e.target.value)}
            className="bg-background border border-border rounded px-2 py-0.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-[#60a5fa]"
          />
        </label>
        <label className="flex items-center gap-2 text-muted-foreground">
          To
          <input
            type="datetime-local"
            value={toDt}
            onChange={e => setToDt(e.target.value)}
            className="bg-background border border-border rounded px-2 py-0.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-[#60a5fa]"
          />
        </label>
        {(fromDt || toDt) && (
          <button
            onClick={() => { setFromDt(''); setToDt('') }}
            className="text-xs text-muted-foreground hover:text-foreground underline"
          >
            reset
          </button>
        )}
        <span className="text-muted-foreground ml-auto">
          showing{' '}
          <span className="text-foreground font-bold">{filteredTurns.length}</span>
          {' '}/ {assistantTurns.length} assistant turns
        </span>
      </div>

      <div className="p-4 space-y-6">

        {/* ── Summary stats ──────────────────────────────────────────────── */}
        <div>
          <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-widest mb-2">
            Summary
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { label: 'Input',     value: formatTokens(summary.input),     color: TOKEN_COLORS.input },
              { label: 'Output',    value: formatTokens(summary.output),    color: TOKEN_COLORS.output },
              { label: 'Cached',    value: formatTokens(summary.cached),    color: TOKEN_COLORS.cached },
              { label: 'Reasoning', value: formatTokens(summary.reasoning), color: TOKEN_COLORS.reasoning },
              { label: 'Total',     value: formatTokens(summary.total),     color: 'var(--foreground)' },
              { label: 'Total cost',value: formatCost(summary.cost),        color: '#d97706' },
              { label: 'Avg/turn',  value: formatTokens(summary.avgPerTurn), color: 'var(--foreground)' },
              { label: 'Cache hit', value: `${summary.cacheHitRate}%`,      color: TOKEN_COLORS.cached },
            ].map(s => (
              <div key={s.label} className="bg-background border border-border rounded px-3 py-2">
                <div className="text-[10px] text-muted-foreground uppercase tracking-wide">{s.label}</div>
                <div className="text-sm font-bold mt-0.5" style={{ color: s.color }}>{s.value}</div>
              </div>
            ))}
          </div>
        </div>

        {/* ── Token usage over time ──────────────────────────────────────── */}
        <div>
          <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-widest mb-2">
            Token Usage per Turn
          </h4>
          <ResponsiveContainer width="100%" height={180}>
            <AreaChart data={tokenChartData} margin={{ top: 4, right: 8, bottom: 4, left: 0 }}>
              <defs>
                {(['input','output','cached','reasoning'] as const).map(k => (
                  <linearGradient key={k} id={`grad-${k}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor={TOKEN_COLORS[k]} stopOpacity={0.3} />
                    <stop offset="95%" stopColor={TOKEN_COLORS[k]} stopOpacity={0}   />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="turn" tick={{ fontSize: 9, fill: 'var(--muted-foreground)' }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 9, fill: 'var(--muted-foreground)' }} tickLine={false} axisLine={false} tickFormatter={formatTokens} width={48} />
              <Tooltip
                contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 4, fontSize: 11 }}
                formatter={(val: number | undefined, name: string | undefined) => [formatTokens(val ?? 0), name ?? '']}
              />
              {(['input','output','cached','reasoning'] as const).map(k => (
                <Area
                  key={k}
                  type="monotone"
                  dataKey={k}
                  stroke={TOKEN_COLORS[k]}
                  strokeWidth={1.5}
                  fill={`url(#grad-${k})`}
                  dot={false}
                  activeDot={{ r: 3 }}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* ── Context growth ─────────────────────────────────────────────── */}
        <div>
          <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-widest mb-2">
            Context Growth (Input Tokens)
          </h4>
          <ResponsiveContainer width="100%" height={140}>
            <AreaChart data={contextGrowthData} margin={{ top: 4, right: 8, bottom: 4, left: 0 }}>
              <defs>
                <linearGradient id="grad-ctx" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor={TOKEN_COLORS.input} stopOpacity={0.35} />
                  <stop offset="95%" stopColor={TOKEN_COLORS.input} stopOpacity={0}    />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="turn" tick={{ fontSize: 9, fill: 'var(--muted-foreground)' }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 9, fill: 'var(--muted-foreground)' }} tickLine={false} axisLine={false} tickFormatter={formatTokens} width={48} />
              <Tooltip
                contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 4, fontSize: 11 }}
                formatter={(val: number | undefined) => [formatTokens(val ?? 0), 'Input tokens']}
              />
              {compactionMarkers.map(x => (
                <ReferenceLine key={x} x={x} stroke="#f59e0b" strokeDasharray="4 2"
                  label={{ value: 'compact', position: 'top', fontSize: 8, fill: '#f59e0b' }} />
              ))}
              <Area type="monotone" dataKey="input" stroke={TOKEN_COLORS.input} strokeWidth={1.5} fill="url(#grad-ctx)" dot={false} activeDot={{ r: 3 }} />
            </AreaChart>
          </ResponsiveContainer>
          {compactionMarkers.length > 0 && (
            <p className="text-[10px] text-amber-400 mt-1">
              Dashed lines mark compaction events (context window was summarised)
            </p>
          )}
        </div>

        {/* ── Cost per turn ──────────────────────────────────────────────── */}
        <div>
          <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-widest mb-2">
            Cost per Turn
          </h4>
          <ResponsiveContainer width="100%" height={120}>
            <BarChart data={costChartData} margin={{ top: 4, right: 8, bottom: 4, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="turn" tick={{ fontSize: 9, fill: 'var(--muted-foreground)' }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 9, fill: 'var(--muted-foreground)' }} tickLine={false} axisLine={false} tickFormatter={v => formatCost(v)} width={56} />
              <Tooltip
                contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 4, fontSize: 11 }}
                formatter={(val: number | undefined) => [formatCost(val ?? 0), 'Cost']}
              />
              <Bar dataKey="cost" fill="#d97706" radius={[2, 2, 0, 0]} maxBarSize={24} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* ── Cumulative cost over time ──────────────────────────────────── */}
        {cumulativeCostData.length > 1 && (
          <div>
            <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-widest mb-2">
              Cumulative Cost Over Time
            </h4>
            <p className="text-[11px] text-muted-foreground/60 mb-2">
              Flat periods = no activity. Steep rises = heavy token usage.
            </p>
            <ResponsiveContainer width="100%" height={180}>
              <AreaChart data={cumulativeCostData} margin={{ top: 4, right: 8, bottom: 4, left: 0 }}>
                <defs>
                  <linearGradient id="gradCumCost" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#d97706" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#d97706" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="time"
                  tick={{ fontSize: 9, fill: 'var(--muted-foreground)' }}
                  tickLine={false}
                  axisLine={false}
                  interval="preserveStartEnd"
                />
                <YAxis
                  tick={{ fontSize: 9, fill: 'var(--muted-foreground)' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={v => formatCost(v as number)}
                  width={56}
                />
                <Tooltip
                  contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 4, fontSize: 11 }}
                  formatter={(val: number | undefined) => [formatCost(val ?? 0), 'Cumulative Cost']}
                  labelFormatter={(label) => String(label)}
                />
                <Area
                  type="stepAfter"
                  dataKey="cost"
                  stroke="#d97706"
                  strokeWidth={2}
                  fill="url(#gradCumCost)"
                  dot={false}
                  activeDot={{ r: 3, fill: '#fbbf24' }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* ── Tool breakdown ─────────────────────────────────────────────── */}
        {regularTools.length > 0 && (
          <div>
            <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-widest mb-2">
              Tool Breakdown
            </h4>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-muted-foreground border-b border-border">
                    <th className="pb-1 pr-4 font-medium">Tool Name</th>
                    <th className="pb-1 pr-4 font-medium">Category</th>
                    <th className="pb-1 pr-4 font-medium">Calls</th>
                    <th className="pb-1 font-medium">Turns Used In</th>
                  </tr>
                </thead>
                <tbody>
                  {regularTools.map(tool => (
                    <tr key={tool.name} className="border-b border-border/50 hover:bg-muted/20">
                      <td className="py-1 pr-4 font-mono text-foreground">{tool.name}</td>
                      <td className="py-1 pr-4 text-muted-foreground">{tool.category}</td>
                      <td className="py-1 pr-4 font-bold text-foreground">{tool.calls}</td>
                      <td className="py-1 text-muted-foreground">
                        {tool.turnsUsed.length <= 10
                          ? tool.turnsUsed.join(', ')
                          : `${tool.turnsUsed.slice(0, 10).join(', ')} +${tool.turnsUsed.length - 10} more`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ── MCP breakdown ──────────────────────────────────────────────── */}
        {mcpServers.length > 0 && (
          <div>
            <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-widest mb-2">
              MCP Tools
            </h4>
            <div className="space-y-3">
              {mcpServers.map(server => (
                <div key={server.server} className="border border-border rounded p-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-bold text-[#34d399]">{server.server}</span>
                    <span className="text-xs text-muted-foreground">{server.total} calls</span>
                  </div>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left text-muted-foreground border-b border-border">
                        <th className="pb-1 pr-4 font-medium">Tool</th>
                        <th className="pb-1 font-medium">Calls</th>
                      </tr>
                    </thead>
                    <tbody>
                      {server.tools.map(t => (
                        <tr key={t.name} className="border-b border-border/50 hover:bg-muted/20">
                          <td className="py-1 pr-4 font-mono text-foreground">{t.name}</td>
                          <td className="py-1 font-bold text-foreground">{t.calls}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          </div>
        )}

      </div>
    </div>
  )
}
