'use client'

import useSWR from 'swr'
import { TopBar } from '@/components/layout/top-bar'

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

interface SettingsData {
  config_raw: string | null
  version_info: Record<string, unknown> | null
  mcp_servers: string[]
}

export default function SettingsPage() {
  const { data, error, isLoading } = useSWR<SettingsData>('/api/settings', fetcher, { refreshInterval: 0 })

  return (
    <div className="flex flex-col min-h-screen">
      <TopBar title="ai-analytics · settings" subtitle="~/.claude/ and ~/.codex/config.toml" />
      <div className="p-6 space-y-6">
        {error && <p className="text-[#f87171] text-sm font-mono">Error: {String(error)}</p>}
        {isLoading && (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-32 bg-muted rounded animate-pulse" />
            ))}
          </div>
        )}
        {data && (
          <>
            {/* Config TOML */}
            <Card title="Config — ~/.claude/ and ~/.codex/config.toml">
              {data.config_raw ? (
                <pre
                  className="rounded p-4 text-[12px] font-mono leading-relaxed overflow-x-auto whitespace-pre-wrap break-all"
                  style={{
                    background: 'hsl(var(--muted))',
                    color: '#d4d4d4',
                  }}
                >
                  {data.config_raw}
                </pre>
              ) : (
                <p className="text-sm font-mono text-muted-foreground/60">
                  No config file found at ~/.claude/ and ~/.codex/config.toml
                </p>
              )}
            </Card>

            {/* MCP Servers */}
            <Card title="MCP Servers">
              {data.mcp_servers.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {data.mcp_servers.map(server => (
                    <span
                      key={server}
                      className="inline-flex items-center px-3 py-1 rounded-full text-[12px] font-mono border border-border bg-muted text-foreground/80"
                    >
                      <span className="text-[#60a5fa] mr-1.5">{'>'}</span>
                      {server}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm font-mono text-muted-foreground/60">
                  No MCP servers configured
                </p>
              )}
            </Card>

            {/* Version Info */}
            <Card title="Version Info — ~/.claude/ and ~/.codex/version.json">
              {data.version_info ? (
                <div className="space-y-1">
                  {Object.entries(data.version_info).map(([key, value]) => (
                    <div key={key} className="flex items-center gap-3 text-[13px] font-mono">
                      <span className="text-muted-foreground/60 min-w-[140px]">{key}</span>
                      <span className="text-foreground/80">{String(value)}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm font-mono text-muted-foreground/60">
                  No version.json found at ~/.claude/ and ~/.codex/version.json
                </p>
              )}
            </Card>
          </>
        )}
      </div>
    </div>
  )
}
