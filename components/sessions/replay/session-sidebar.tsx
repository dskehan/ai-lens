'use client'

import { formatCost, formatTokens, formatDuration, projectDisplayName } from '@/lib/decode'
import type { CodexReplayData, SessionMeta } from '@/types/ai-lens'

interface Props {
  replay: CodexReplayData
  meta?: SessionMeta
}

function SidebarSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-b border-border/50 pb-3 mb-3">
      <h3 className="text-sm font-bold text-muted-foreground uppercase tracking-widest mb-2">{title}</h3>
      {children}
    </div>
  )
}

export function SessionSidebar({ replay, meta }: Props) {
  let totalInput = 0, totalOutput = 0, totalCached = 0, totalReasoning = 0
  for (const t of replay.turns) {
    if (t.usage) {
      totalInput     += t.usage.input_tokens ?? 0
      totalOutput    += t.usage.output_tokens ?? 0
      totalCached    += t.usage.cached_input_tokens ?? 0
      totalReasoning += t.usage.reasoning_output_tokens ?? 0
    }
  }
  const totalTokens = totalInput + totalOutput + totalCached + totalReasoning
  const pct = (n: number) => totalTokens > 0 ? ((n / totalTokens) * 100).toFixed(1) + '%' : '0%'

  const toolCounts = new Map<string, number>()
  for (const t of replay.turns) {
    for (const tc of t.tool_calls ?? []) {
      toolCounts.set(tc.name, (toolCounts.get(tc.name) ?? 0) + 1)
    }
  }
  const topTools = [...toolCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
  const maxToolCount = topTools[0]?.[1] ?? 1

  const assistantTurns = replay.turns.filter(t => t.type === 'assistant')

  return (
    <div className="text-sm space-y-0">
      <SidebarSection title="Token Breakdown">
        <div className="space-y-1 font-mono">
          {[
            { label: 'Input',     val: totalInput,     color: '#60a5fa' },
            { label: 'Output',    val: totalOutput,    color: '#d97706' },
            { label: 'Cached',    val: totalCached,    color: '#34d399' },
            { label: 'Reasoning', val: totalReasoning, color: '#a78bfa' },
          ].map(({ label, val, color }) => (
            <div key={label} className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground w-20">{label}</span>
              <span style={{ color }} className="font-bold">{formatTokens(val)}</span>
              <span className="text-muted-foreground/50 text-[13px]">{pct(val)}</span>
            </div>
          ))}
          <div className="border-t border-border/50 pt-1 mt-1 flex justify-between font-bold">
            <span className="text-muted-foreground">TOTAL</span>
            <span className="text-foreground">{formatTokens(totalTokens)}</span>
            <span className="text-[#d97706]">{formatCost(replay.total_cost)}</span>
          </div>
        </div>
      </SidebarSection>

      {topTools.length > 0 && (
        <SidebarSection title="Tools Used">
          <div className="space-y-1">
            {topTools.map(([name, count]) => {
              const shortName = name.startsWith('mcp__')
                ? name.split('__').slice(1).join(' · ')
                : name
              const width = Math.round((count / maxToolCount) * 100)
              return (
                <div key={name} className="flex items-center gap-1.5">
                  <span className="text-muted-foreground w-24 truncate" title={name}>{shortName}</span>
                  <div className="flex-1 bg-muted rounded-sm h-1.5 overflow-hidden">
                    <div className="h-full bg-[#d97706]/60 rounded-sm" style={{ width: `${width}%` }} />
                  </div>
                  <span className="text-muted-foreground/60 w-6 text-right">{count}</span>
                </div>
              )
            })}
          </div>
        </SidebarSection>
      )}

      {replay.compactions.length > 0 && (
        <SidebarSection title="Compaction Timeline">
          <div className="space-y-1.5">
            {replay.compactions.map((c, i) => (
              <div key={`${c.uuid}-${i}`} className="flex items-start gap-1.5">
                <span className="text-amber-400">*</span>
                <span className="text-amber-300/80">Turn {c.turn_index}</span>
              </div>
            ))}
          </div>
        </SidebarSection>
      )}

      <SidebarSection title="Session Metadata">
        <div className="space-y-1">
          {[
            { label: 'model',    value: replay.model },
            { label: 'version',  value: replay.cli_version },
            { label: 'turns',    value: String(assistantTurns.length) },
            { label: 'compactions', value: replay.compactions.length > 0 ? String(replay.compactions.length) : undefined },
          ].filter(r => r.value).map(({ label, value }) => (
            <div key={label} className="flex gap-1.5">
              <span className="text-muted-foreground/50 w-20">{label}:</span>
              <span className="text-foreground/80 truncate">{value}</span>
            </div>
          ))}
          {meta && (
            <>
              <div className="flex gap-1.5">
                <span className="text-muted-foreground/50 w-20">project:</span>
                <span className="text-foreground/80 truncate">{projectDisplayName(meta.project_path ?? '')}</span>
              </div>
              <div className="flex gap-1.5">
                <span className="text-muted-foreground/50 w-20">duration:</span>
                <span className="text-foreground/80">{formatDuration(meta.duration_minutes ?? 0)}</span>
              </div>
              <div className="flex gap-1.5">
                <span className="text-muted-foreground/50 w-20">approval:</span>
                <span className="text-foreground/80">{meta.approval_mode}</span>
              </div>
              {meta.git_branch && (
                <div className="flex gap-1.5">
                  <span className="text-muted-foreground/50 w-20">branch:</span>
                  <span className="text-foreground/80">{meta.git_branch}</span>
                </div>
              )}
            </>
          )}
        </div>
      </SidebarSection>
    </div>
  )
}
