'use client'

import useSWR from 'swr'
import { TopBar } from '@/components/layout/top-bar'
import { CostOverTimeChart } from '@/components/costs/cost-over-time-chart'
import { CostByProjectChart } from '@/components/costs/cost-by-project-chart'
import { ModelTokenTable } from '@/components/costs/model-token-table'
import { formatCost } from '@/lib/decode'
import { PRICING } from '@/lib/pricing'
import type { CostAnalytics } from '@/types/ai-lens'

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

export default function CostsPage() {
  const { data, error, isLoading } = useSWR<CostAnalytics>('/api/costs', fetcher, { refreshInterval: 5_000 })

  return (
    <div className="flex flex-col min-h-screen">
      <TopBar title="ai-analytics · costs" subtitle="estimated spend from ~/.claude/ and ~/.codex/" />
      <div className="p-6 space-y-6">
        {error && <p className="text-[#f87171] text-sm font-mono">Error: {String(error)}</p>}
        {isLoading && (
          <div className="space-y-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-32 bg-muted rounded animate-pulse" />
            ))}
          </div>
        )}
        {data && (
          <>
            {/* Hero row */}
            <div className="flex flex-wrap gap-6 py-3 border-b border-border items-center">
              <div>
                <p className="text-[12px] text-muted-foreground uppercase tracking-wider">Total Estimated Cost</p>
                <p className="text-2xl font-bold text-[#d97706]">{formatCost(data.total_cost)}</p>
              </div>
            </div>

            {data.daily.length > 0 && (
              <Card title="Cost Over Time">
                <CostOverTimeChart daily={data.daily} />
              </Card>
            )}

            {data.by_project.length > 0 && (
              <Card title="Cost by Project">
                <CostByProjectChart projects={data.by_project} />
              </Card>
            )}

            <Card title="Per-Model Token Breakdown">
              <ModelTokenTable models={data.models} />
            </Card>

            {/* Pricing reference */}
            <Card title="Pricing Reference — Estimates Only">
              <div className="overflow-x-auto">
                <table className="w-full text-[13px] font-mono">
                  <thead>
                    <tr className="border-b border-border">
                      {['Model', 'Input /MTok', 'Output /MTok', 'Cached /MTok', 'Reasoning /MTok'].map(h => (
                        <th key={h} className={`py-2 text-[12px] font-bold text-muted-foreground uppercase tracking-wider ${h === 'Model' ? 'text-left' : 'text-right'}`}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(PRICING).map(([model, p]) => (
                      <tr key={model} className="border-b border-border/30">
                        <td className="py-2 text-foreground/80">{model}</td>
                        <td className="py-2 text-right text-[#60a5fa]">${(p.input * 1_000_000).toFixed(2)}</td>
                        <td className="py-2 text-right text-[#d97706]">${(p.output * 1_000_000).toFixed(2)}</td>
                        <td className="py-2 text-right text-[#34d399]">${(p.cachedInput * 1_000_000).toFixed(2)}</td>
                        <td className="py-2 text-right text-[#a78bfa]">${(p.reasoning * 1_000_000).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="text-[12px] text-muted-foreground/50 mt-2">
                  These are estimates. Update pricing in <code className="text-muted-foreground">lib/pricing.ts</code>
                </p>
              </div>
            </Card>
          </>
        )}
      </div>
    </div>
  )
}
