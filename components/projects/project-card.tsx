'use client'

import Link from 'next/link'
import { formatCost, formatDuration, formatRelativeDate } from '@/lib/decode'
import { categorizeTool, CATEGORY_COLORS, toolDisplayName } from '@/lib/tool-categories'
import type { ProjectSummary } from '@/types/ai-lens'

interface ProjectCardProps {
  project: ProjectSummary
}

export function ProjectCard({ project }: ProjectCardProps) {
  const topTools = Object.entries(project.tool_counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)

  const maxCount = topTools[0]?.[1] ?? 1

  return (
    <Link
      href={`/projects/${encodeURIComponent(project.project_path)}`}
      className="block border border-border rounded-lg bg-card hover:border-primary/40 hover:bg-card/80 transition-colors p-4 space-y-3 group"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <span className="font-bold text-foreground text-[15px] leading-tight group-hover:text-primary transition-colors truncate">
          {project.display_name}
        </span>
        <span className="text-[12px] text-muted-foreground font-mono shrink-0">
          {formatRelativeDate(project.last_active)}
        </span>
      </div>

      {/* Path */}
      <p className="text-[11px] font-mono text-muted-foreground/60 truncate">
        {project.project_path}
      </p>

      {/* Stats row */}
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] font-mono text-muted-foreground">
        <span>
          <span className="text-foreground font-bold">{project.session_count}</span> sessions
        </span>
        <span>
          <span className="text-foreground font-bold">{project.total_messages.toLocaleString()}</span> messages
        </span>
        <span>
          <span className="text-foreground font-bold">{formatDuration(project.total_duration_minutes)}</span>
        </span>
      </div>

      {/* Feature badges */}
      {(project.uses_mcp || project.has_reasoning) && (
        <div className="flex flex-wrap gap-1">
          {project.uses_mcp && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium bg-blue-500/20 text-blue-400 border border-blue-500/30">
              mcp
            </span>
          )}
          {project.has_reasoning && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
              reasoning
            </span>
          )}
        </div>
      )}

      {/* Mini tool chart */}
      {topTools.length > 0 && (
        <div className="space-y-1">
          {topTools.map(([name, count]) => {
            const cat = categorizeTool(name)
            const color = CATEGORY_COLORS[cat]
            const pct = (count / maxCount) * 100
            return (
              <div key={name} className="flex items-center gap-2">
                <span className="text-[10px] font-mono text-muted-foreground/60 w-24 truncate shrink-0">
                  {toolDisplayName(name)}
                </span>
                <div className="flex-1 h-1 rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${pct}%`, backgroundColor: color }}
                  />
                </div>
                <span className="text-[10px] font-mono text-muted-foreground/60 w-6 text-right shrink-0">
                  {count}
                </span>
              </div>
            )
          })}
        </div>
      )}

      {/* Branches */}
      {project.branches.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {project.branches.slice(0, 4).map((branch) => (
            <span
              key={branch}
              className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono bg-muted text-muted-foreground border border-border/50"
            >
              {branch}
            </span>
          ))}
          {project.branches.length > 4 && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono text-muted-foreground/50">
              +{project.branches.length - 4} more
            </span>
          )}
        </div>
      )}

      {/* Footer: cost */}
      <div className="pt-1 border-t border-border/40">
        <span className="text-[13px] font-bold font-mono text-[#d97706]">
          {formatCost(project.estimated_cost)}
        </span>
      </div>
    </Link>
  )
}
