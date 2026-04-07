'use client'

import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts'
import type { ModelUsage } from '@/types/ai-lens'
import { formatTokens } from '@/lib/decode'

interface Props {
  modelUsage: Record<string, ModelUsage>
}

const MODEL_COLORS = [
  '#d97706', // orange
  '#34d399', // green
  '#60a5fa', // blue
  '#a78bfa', // purple
  '#fbbf24', // amber
]

function shortModelName(model: string): string {
  // Codex models
  if (model === 'gpt-5.3-codex')       return 'GPT-5.3 Codex'
  if (model === 'gpt-5.4')             return 'GPT-5.4'
  if (model === 'gpt-5.3-codex-spark') return 'Spark'
  if (model === 'gpt-5.3')             return 'GPT-5.3'
  if (model === 'gpt-5.2-codex')       return 'GPT-5.2 Codex'
  if (model === 'gpt-5.2')             return 'GPT-5.2'
  if (model === 'gpt-5.1-codex-max')   return 'GPT-5.1 Max'
  // Claude models
  if (model.includes('opus-4-6'))      return 'Opus 4.6'
  if (model.includes('opus-4-5'))      return 'Opus 4.5'
  if (model.includes('sonnet-4-6'))    return 'Sonnet 4.6'
  if (model.includes('sonnet-4-5'))    return 'Sonnet 4.5'
  if (model.includes('haiku-4-5'))     return 'Haiku 4.5'
  if (model === 'unknown')             return 'Unknown'
  return model
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function CustomTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null
  const { name, value } = payload[0]
  return (
    <div className="bg-card border border-border rounded px-3 py-2 text-[13px]">
      <p className="text-muted-foreground">{name}</p>
      <p className="text-foreground font-bold">{formatTokens(value)} tokens</p>
    </div>
  )
}

export function ModelBreakdownDonut({ modelUsage }: Props) {
  const data = Object.entries(modelUsage)
    .map(([model, usage]) => ({
      name: shortModelName(model),
      value: (usage.inputTokens ?? 0) + (usage.outputTokens ?? 0) + (usage.cachedInputTokens ?? 0) + (usage.reasoningOutputTokens ?? 0),
    }))
    .filter(d => d.value > 0)
    .sort((a, b) => b.value - a.value)

  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center h-48 text-muted-foreground text-sm">
        no model data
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
          {data.map((_, i) => (
            <Cell key={i} fill={MODEL_COLORS[i % MODEL_COLORS.length]} />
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
