'use client'

import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend,
} from 'recharts'
import type { SessionEnriched } from '@/types/ai-lens'

interface Props {
  sessions: SessionEnriched[]
}

const COLORS: Record<string, string> = {
  'codex':        '#3b82f6',  // blue
  'claude-code':  '#d97706',  // amber
  'unknown':      '#6b7280',  // gray
}

const LABELS: Record<string, string> = {
  'codex':        'Codex',
  'claude-code':  'Claude Code',
  'unknown':      'Unknown',
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function CustomTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null
  const { name, value } = payload[0]
  return (
    <div className="bg-card border border-border rounded px-3 py-2 text-[13px]">
      <p className="text-muted-foreground">{name}</p>
      <p className="text-foreground font-bold">{value} sessions</p>
    </div>
  )
}

export function SourceBreakdownDonut({ sessions }: Props) {
  const counts: Record<string, number> = {}
  for (const s of sessions) {
    const key = s.session_source ?? 'unknown'
    counts[key] = (counts[key] ?? 0) + 1
  }

  const data = Object.entries(counts)
    .map(([key, value]) => ({
      name: LABELS[key] ?? key,
      value,
      key,
    }))
    .sort((a, b) => b.value - a.value)

  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center h-48 text-muted-foreground text-sm">
        no session data
      </div>
    )
  }

  return (
    <ResponsiveContainer width="100%" height={220}>
      <PieChart>
        <Pie
          data={data}
          cx="50%"
          cy="45%"
          innerRadius={55}
          outerRadius={85}
          paddingAngle={2}
          dataKey="value"
          strokeWidth={0}
        >
          {data.map((d) => (
            <Cell key={d.key} fill={COLORS[d.key] ?? '#6b7280'} />
          ))}
        </Pie>
        <Tooltip content={<CustomTooltip />} />
        <Legend
          iconType="circle"
          iconSize={8}
          wrapperStyle={{ fontSize: 12 }}
          formatter={(value) => (
            <span style={{ color: 'var(--muted-foreground)', fontSize: 12 }}>{value}</span>
          )}
        />
      </PieChart>
    </ResponsiveContainer>
  )
}
