import { NextResponse } from 'next/server'
import { getAllSessions, estimateCost } from '@/lib/unified-reader'
import { projectDisplayName } from '@/lib/decode'
import type { CostAnalytics, ModelCostBreakdown, DailyCost, ProjectCost } from '@/types/ai-lens'

export const dynamic = 'force-dynamic'

export async function GET() {
  const sessions = await getAllSessions()

  if (sessions.length === 0) {
    return NextResponse.json({ error: 'No sessions found' }, { status: 404 })
  }

  // ── Per-model breakdown ──
  const modelMap = new Map<string, {
    input: number; output: number; cached: number; reasoning: number; cost: number
  }>()
  for (const s of sessions) {
    const model = s.model ?? (s.session_source === 'claude-code' ? 'claude-opus-4-6' : 'unknown')
    const existing = modelMap.get(model) ?? { input: 0, output: 0, cached: 0, reasoning: 0, cost: 0 }
    existing.input += s.input_tokens
    existing.output += s.output_tokens
    existing.cached += s.cached_input_tokens
    existing.reasoning += s.reasoning_output_tokens
    existing.cost += estimateCost(s)
    modelMap.set(model, existing)
  }

  let totalCost = 0
  const models: ModelCostBreakdown[] = [...modelMap.entries()].map(([model, t]) => {
    totalCost += t.cost
    return {
      model,
      input_tokens: t.input,
      output_tokens: t.output,
      cached_input_tokens: t.cached,
      reasoning_tokens: t.reasoning,
      estimated_cost: t.cost,
    }
  }).sort((a, b) => b.estimated_cost - a.estimated_cost)

  // ── Daily cost ──
  const dailyMap = new Map<string, Record<string, number>>()
  for (const s of sessions) {
    const date = s.start_time.slice(0, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue
    const model = s.model ?? 'unknown'
    const cost = estimateCost(s)
    const existing = dailyMap.get(date) ?? {}
    existing[model] = (existing[model] ?? 0) + cost
    dailyMap.set(date, existing)
  }

  const daily: DailyCost[] = [...dailyMap.entries()]
    .map(([date, costs]) => ({
      date,
      costs,
      total: Object.values(costs).reduce((a, b) => a + b, 0),
    }))
    .sort((a, b) => a.date.localeCompare(b.date))

  // ── Cost by project ──
  const projectMap = new Map<string, { cost: number; input: number; output: number }>()
  for (const s of sessions) {
    const pp = s.project_path
    const existing = projectMap.get(pp) ?? { cost: 0, input: 0, output: 0 }
    existing.cost += estimateCost(s)
    existing.input += s.input_tokens
    existing.output += s.output_tokens
    projectMap.set(pp, existing)
  }

  const by_project: ProjectCost[] = [...projectMap.entries()]
    .map(([pp, data]) => ({
      slug: pp,
      display_name: projectDisplayName(pp),
      estimated_cost: data.cost,
      input_tokens: data.input,
      output_tokens: data.output,
    }))
    .sort((a, b) => b.estimated_cost - a.estimated_cost)
    .slice(0, 20)

  const result: CostAnalytics = { total_cost: totalCost, models, daily, by_project }
  return NextResponse.json(result)
}
