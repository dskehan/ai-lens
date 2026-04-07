import { NextResponse } from 'next/server'
import { getAllSessions } from '@/lib/unified-reader'
import { categorizeTool, isMcpTool, parseMcpTool } from '@/lib/tool-categories'
import type { ToolsAnalytics, ToolSummary, McpServerSummary, VersionRecord } from '@/types/ai-lens'

export const dynamic = 'force-dynamic'

export async function GET() {
  const sessions = await getAllSessions()
  const totalSessions = sessions.length

  // ── Aggregate tool counts across all sessions ──────────────────────────────
  const toolTotals = new Map<string, number>()
  const toolSessionCount = new Map<string, Set<string>>()
  const mcpServerCalls = new Map<string, Map<string, number>>()
  const mcpServerSessions = new Map<string, Set<string>>()

  for (const s of sessions) {
    const sid = s.session_id
    for (const [tool, count] of Object.entries(s.tool_counts ?? {})) {
      toolTotals.set(tool, (toolTotals.get(tool) ?? 0) + count)
      if (!toolSessionCount.has(tool)) toolSessionCount.set(tool, new Set())
      toolSessionCount.get(tool)!.add(sid)

      if (isMcpTool(tool)) {
        const parsed = parseMcpTool(tool)
        if (parsed) {
          if (!mcpServerCalls.has(parsed.server)) mcpServerCalls.set(parsed.server, new Map())
          if (!mcpServerSessions.has(parsed.server)) mcpServerSessions.set(parsed.server, new Set())
          const srv = mcpServerCalls.get(parsed.server)!
          srv.set(parsed.tool, (srv.get(parsed.tool) ?? 0) + count)
          mcpServerSessions.get(parsed.server)!.add(sid)
        }
      }
    }
  }

  // ── Build ToolSummary list ─────────────────────────────────────────────────
  const tools: ToolSummary[] = [...toolTotals.entries()]
    .map(([name, total_calls]) => ({
      name,
      category: categorizeTool(name),
      total_calls,
      session_count: toolSessionCount.get(name)?.size ?? 0,
    }))
    .sort((a, b) => b.total_calls - a.total_calls)

  const total_tool_calls = tools.reduce((s, t) => s + t.total_calls, 0)

  // ── MCP server summaries ───────────────────────────────────────────────────
  const mcp_servers: McpServerSummary[] = [...mcpServerCalls.entries()]
    .map(([server_name, toolMap]) => {
      const toolArr = [...toolMap.entries()]
        .map(([name, calls]) => ({ name, calls }))
        .sort((a, b) => b.calls - a.calls)
      const total_calls = toolArr.reduce((s, t) => s + t.calls, 0)
      return {
        server_name,
        tools: toolArr,
        total_calls,
        session_count: mcpServerSessions.get(server_name)?.size ?? 0,
      }
    })
    .sort((a, b) => b.total_calls - a.total_calls)

  // ── Feature adoption ──────────────────────────────────────────────────────
  const featureCounts = {
    mcp:         sessions.filter(s => s.uses_mcp || Object.keys(s.tool_counts ?? {}).some(isMcpTool)).length,
    reasoning:   sessions.filter(s => s.has_reasoning).length,
    multi_agent: sessions.filter(s => s.is_multi_agent).length,
    compaction:  sessions.filter(s => s.has_compaction).length,
  }

  const feature_adoption: Record<string, { sessions: number; percentage: number }> = {}
  for (const [key, count] of Object.entries(featureCounts)) {
    feature_adoption[key] = {
      sessions: count,
      percentage: totalSessions > 0 ? (count / totalSessions) * 100 : 0,
    }
  }

  // ── Version history ───────────────────────────────────────────────────────
  const versionData = new Map<string, { sessions: Set<string>; dates: string[] }>()
  for (const s of sessions) {
    const ver = s.cli_version
    if (!ver) continue
    if (!versionData.has(ver)) versionData.set(ver, { sessions: new Set(), dates: [] })
    const vd = versionData.get(ver)!
    vd.sessions.add(s.session_id)
    if (s.start_time) vd.dates.push(s.start_time)
  }

  const versions: VersionRecord[] = [...versionData.entries()]
    .map(([version, data]) => {
      const sortedDates = data.dates.sort()
      return {
        version,
        session_count: data.sessions.size,
        first_seen: sortedDates[0] ?? '',
        last_seen: sortedDates[sortedDates.length - 1] ?? '',
      }
    })
    .sort((a, b) => b.last_seen.localeCompare(a.last_seen))

  // ── Git branches ──────────────────────────────────────────────────────────
  const branchSessions = new Map<string, number>()
  for (const s of sessions) {
    const branch = s.git_branch
    if (!branch || branch === 'HEAD') continue
    branchSessions.set(branch, (branchSessions.get(branch) ?? 0) + 1)
  }

  const branches = [...branchSessions.entries()]
    .map(([branch, count]) => ({ branch, sessions: count }))
    .sort((a, b) => b.sessions - a.sessions)
    .slice(0, 15)

  const result: ToolsAnalytics = {
    tools,
    mcp_servers,
    feature_adoption,
    versions,
    branches,
    total_tool_calls,
  }

  return NextResponse.json(result)
}
