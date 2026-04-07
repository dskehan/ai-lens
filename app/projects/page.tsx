'use client'

import { useState, useMemo } from 'react'
import useSWR from 'swr'
import { TopBar } from '@/components/layout/top-bar'
import { ProjectCard } from '@/components/projects/project-card'
import type { ProjectSummary } from '@/types/ai-lens'

const fetcher = (url: string) =>
  fetch(url).then(r => { if (!r.ok) throw new Error(`API error ${r.status}`); return r.json() })

type SortKey = 'last_active' | 'estimated_cost' | 'session_count'

const SORT_BUTTONS: { key: SortKey; label: string }[] = [
  { key: 'last_active',    label: 'Recent'   },
  { key: 'estimated_cost', label: 'Cost'     },
  { key: 'session_count',  label: 'Sessions' },
]

const SOURCE_LABELS: Record<string, string> = {
  'codex_cli_rs':   'Codex CLI',
  'codex-tui':      'Codex TUI',
  'Codex Desktop':  'Desktop',
  'Claude Code':    'Claude Code',
  'farfield':       'Farfield',
}

export default function ProjectsPage() {
  const [sortKey, setSortKey] = useState<SortKey>('last_active')
  const [search, setSearch] = useState('')
  const [sourceFilter, setSourceFilter] = useState<string | null>(null)

  const { data, error, isLoading } = useSWR<{ projects: ProjectSummary[] }>(
    '/api/projects',
    fetcher,
    { refreshInterval: 5_000 }
  )

  // Collect all unique sources across projects
  const allSources = useMemo(() => {
    if (!data?.projects) return []
    const set = new Set<string>()
    for (const p of data.projects) {
      for (const s of p.sources ?? []) set.add(s)
    }
    return [...set].sort()
  }, [data])

  const filtered = useMemo(() => {
    if (!data?.projects) return []
    let list = data.projects

    if (search.trim()) {
      const q = search.toLowerCase()
      list = list.filter(
        p =>
          p.display_name.toLowerCase().includes(q) ||
          p.project_path.toLowerCase().includes(q)
      )
    }

    if (sourceFilter) {
      list = list.filter(p => (p.sources ?? []).includes(sourceFilter))
    }

    return [...list].sort((a, b) => {
      if (sortKey === 'last_active') {
        return new Date(b.last_active).getTime() - new Date(a.last_active).getTime()
      }
      if (sortKey === 'estimated_cost') {
        return b.estimated_cost - a.estimated_cost
      }
      return b.session_count - a.session_count
    })
  }, [data, sortKey, search, sourceFilter])

  return (
    <div className="flex flex-col min-h-screen">
      <TopBar
        title="ai-analytics · projects"
        subtitle={data ? `${data.projects.length} projects` : 'loading...'}
      />
      <div className="p-6 space-y-4">
        {error && (
          <p className="text-[#f87171] text-sm font-mono">Error: {String(error)}</p>
        )}

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1">
            {SORT_BUTTONS.map(({ key, label }) => (
              <button
                key={key}
                onClick={() => setSortKey(key)}
                className={[
                  'px-3 py-1.5 rounded text-[12px] font-mono transition-colors',
                  sortKey === key
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground hover:text-foreground hover:bg-muted/80',
                ].join(' ')}
              >
                {label}
              </button>
            ))}
          </div>

          <span className="text-border">|</span>

          {/* Source filter */}
          <div className="flex items-center gap-1">
            <button
              onClick={() => setSourceFilter(null)}
              className={[
                'px-3 py-1.5 rounded text-[12px] font-mono transition-colors',
                sourceFilter === null
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground hover:text-foreground hover:bg-muted/80',
              ].join(' ')}
            >
              All
            </button>
            {allSources.map(src => (
              <button
                key={src}
                onClick={() => setSourceFilter(sourceFilter === src ? null : src)}
                className={[
                  'px-3 py-1.5 rounded text-[12px] font-mono transition-colors',
                  sourceFilter === src
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground hover:text-foreground hover:bg-muted/80',
                ].join(' ')}
              >
                {SOURCE_LABELS[src] ?? src}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="search projects..."
            className="bg-muted border border-border rounded px-3 py-1.5 text-sm font-mono text-foreground w-56 focus:outline-none focus:border-primary/50"
          />

          <span className="ml-auto text-[13px] text-muted-foreground font-mono">
            {filtered.length} project{filtered.length !== 1 ? 's' : ''}
          </span>
        </div>

        {/* Loading skeleton */}
        {isLoading && (
          <div className="grid grid-cols-1 sm:grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-48 bg-muted rounded-lg animate-pulse" />
            ))}
          </div>
        )}

        {/* Grid */}
        {!isLoading && filtered.length === 0 && data && (
          <p className="text-muted-foreground text-sm font-mono">No projects match filters.</p>
        )}
        {!isLoading && filtered.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map(project => (
              <ProjectCard key={project.project_path} project={project} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
