'use client'

import { useState, useMemo } from 'react'
import useSWR from 'swr'
import Link from 'next/link'
import { TopBar } from '@/components/layout/top-bar'
import type { HistoryEntry } from '@/types/ai-lens'

const fetcher = (url: string) =>
  fetch(url).then(r => { if (!r.ok) throw new Error(`API error ${r.status}`); return r.json() })

function formatTime(ts: number) {
  const d = new Date(ts * 1000)
  return d.toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit',
  })
}

const PAGE_SIZE = 25
const TRUNCATE_LEN = 200

function EntryRow({ entry }: { entry: HistoryEntry }) {
  const [expanded, setExpanded] = useState(false)
  const text = entry.display || '—'
  const isTruncatable = text.length > TRUNCATE_LEN
  const displayText = isTruncatable && !expanded ? text.slice(0, TRUNCATE_LEN) + '…' : text

  return (
    <div className="border border-border rounded bg-card px-4 py-3 hover:border-primary/30 transition-colors">
      <p className="text-sm font-mono text-foreground leading-relaxed break-words">
        {displayText}
        {isTruncatable && (
          <button
            onClick={() => setExpanded(e => !e)}
            className="ml-2 text-xs text-primary/70 hover:text-primary underline underline-offset-2 transition-colors"
          >
            {expanded ? 'collapse' : 'expand'}
          </button>
        )}
      </p>
      <div className="flex flex-wrap items-center gap-3 mt-1.5">
        {entry.timestamp > 0 && (
          <span className="text-xs font-mono text-muted-foreground/60">
            {formatTime(entry.timestamp)}
          </span>
        )}
        {entry.sessionId && (
          <Link
            href={`/sessions/${entry.sessionId}`}
            className="text-xs font-mono text-primary/80 bg-primary/10 px-1.5 py-0.5 rounded hover:bg-primary/20 transition-colors"
          >
            session ↗
          </Link>
        )}
      </div>
    </div>
  )
}

export default function HistoryPage() {
  const { data, error, isLoading } = useSWR<{ entries: HistoryEntry[]; total: number }>(
    '/api/history',
    fetcher,
    { refreshInterval: 5_000 }
  )
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const entries = useMemo(() => {
    const all = data?.entries ?? []
    if (!search) return all
    const q = search.toLowerCase()
    return all.filter(e => e.display?.toLowerCase().includes(q))
  }, [data, search])

  const totalPages = Math.ceil(entries.length / PAGE_SIZE)
  const pageEntries = entries.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  function handleSearch(v: string) {
    setSearch(v)
    setPage(1)
  }

  return (
    <div className="flex flex-col min-h-screen">
      <TopBar
        title="ai-analytics · history"
        subtitle="~/.claude/ and ~/.codex/history.jsonl"
      />
      <div className="p-4 md:p-6 space-y-4">
        {error && <p className="text-[#f87171] text-sm font-mono">Error: {String(error)}</p>}
        {isLoading && (
          <div className="space-y-2">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-14 bg-muted rounded animate-pulse" />
            ))}
          </div>
        )}
        {data && (
          <>
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
              <div className="flex-1 border border-border rounded bg-card w-full">
                <input
                  className="w-full bg-transparent px-4 py-2.5 text-sm font-mono text-foreground placeholder-muted-foreground/50 outline-none"
                  placeholder="search history..."
                  value={search}
                  onChange={e => handleSearch(e.target.value)}
                />
              </div>
              <p className="text-sm font-mono text-muted-foreground whitespace-nowrap">
                <span className="text-[#fbbf24] font-bold">{entries.length}</span> entries
              </p>
            </div>

            {pageEntries.length === 0 ? (
              <p className="text-muted-foreground/60 text-sm font-mono text-center py-12">
                {(data.total ?? 0) === 0
                  ? 'No history found in ~/.claude/ and ~/.codex/history.jsonl'
                  : 'No entries match your search.'}
              </p>
            ) : (
              <>
                <div className="space-y-1">
                  {pageEntries.map((entry, i) => (
                    <EntryRow key={i} entry={entry} />
                  ))}
                </div>

                {totalPages > 1 && (
                  <div className="flex items-center justify-center gap-2 pt-2">
                    <button
                      onClick={() => setPage(p => Math.max(1, p - 1))}
                      disabled={page === 1}
                      className="px-3 py-1.5 text-sm font-mono border border-border rounded text-muted-foreground hover:text-foreground hover:border-primary/40 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                      ← prev
                    </button>
                    <span className="text-sm font-mono text-muted-foreground/60">
                      {page} / {totalPages}
                    </span>
                    <button
                      onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                      disabled={page === totalPages}
                      className="px-3 py-1.5 text-sm font-mono border border-border rounded text-muted-foreground hover:text-foreground hover:border-primary/40 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                      next →
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  )
}
