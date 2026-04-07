'use client'

interface BadgeProps {
  has_compaction?: boolean
  uses_mcp?: boolean
  has_reasoning?: boolean
  is_multi_agent?: boolean
}

export function SessionBadges({
  has_compaction,
  uses_mcp,
  has_reasoning,
  is_multi_agent,
}: BadgeProps) {
  return (
    <div className="flex flex-wrap gap-1">
      {has_compaction && (
        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[12px] font-medium bg-amber-500/20 text-amber-400 border border-amber-500/30">
          compacted
        </span>
      )}
      {uses_mcp && (
        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[12px] font-medium bg-blue-500/20 text-blue-400 border border-blue-500/30">
          mcp
        </span>
      )}
      {has_reasoning && (
        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[12px] font-medium bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
          reasoning
        </span>
      )}
      {is_multi_agent && (
        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[12px] font-medium bg-purple-500/20 text-purple-400 border border-purple-500/30">
          multi-agent
        </span>
      )}
    </div>
  )
}
