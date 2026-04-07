import { NextResponse } from 'next/server'
import { getAllSessions } from '@/lib/unified-reader'
import { estimateCost } from '@/lib/unified-reader'
import { projectDisplayName } from '@/lib/decode'
import type { ProjectSummary } from '@/types/ai-lens'

export const dynamic = 'force-dynamic'

export async function GET() {
  const sessions = await getAllSessions()

  const projectMap = new Map<string, ProjectSummary>()

  for (const session of sessions) {
    const key = session.project_path
    const cost = estimateCost(session)

    if (!projectMap.has(key)) {
      projectMap.set(key, {
        slug: encodeURIComponent(key),
        project_path: key,
        display_name: projectDisplayName(key),
        session_count: 0,
        total_messages: 0,
        total_duration_minutes: 0,
        estimated_cost: 0,
        input_tokens: 0,
        output_tokens: 0,
        cached_input_tokens: 0,
        reasoning_output_tokens: 0,
        tool_counts: {},
        last_active: session.updated_time,
        first_active: session.start_time,
        uses_mcp: false,
        has_reasoning: false,
        branches: [],
        sources: [],
      })
    }

    const proj = projectMap.get(key)!

    proj.session_count += 1
    proj.total_messages += session.user_message_count + session.assistant_message_count
    proj.total_duration_minutes += session.duration_minutes
    proj.estimated_cost += cost
    proj.input_tokens += session.input_tokens
    proj.output_tokens += session.output_tokens
    proj.cached_input_tokens += session.cached_input_tokens
    proj.reasoning_output_tokens += session.reasoning_output_tokens

    // Merge tool_counts
    for (const [tool, count] of Object.entries(session.tool_counts)) {
      proj.tool_counts[tool] = (proj.tool_counts[tool] ?? 0) + count
    }

    // last_active: max updated_time
    if (session.updated_time > proj.last_active) {
      proj.last_active = session.updated_time
    }

    // first_active: min start_time
    if (session.start_time < proj.first_active) {
      proj.first_active = session.start_time
    }

    if (session.uses_mcp) proj.uses_mcp = true
    if (session.has_reasoning) proj.has_reasoning = true

    if (session.git_branch && !proj.branches.includes(session.git_branch)) {
      proj.branches.push(session.git_branch)
    }

    let src = session.originator ?? session.source ?? 'unknown'
    if (src === 'codex-tui') src = 'codex_cli_rs'
    if (!proj.sources.includes(src)) {
      proj.sources.push(src)
    }
  }

  const projects: ProjectSummary[] = Array.from(projectMap.values())

  // Disambiguate duplicate display_names by prepending parent dir
  const nameCounts = new Map<string, number>()
  for (const p of projects) {
    nameCounts.set(p.display_name, (nameCounts.get(p.display_name) ?? 0) + 1)
  }
  for (const p of projects) {
    if ((nameCounts.get(p.display_name) ?? 0) > 1) {
      const parts = p.project_path.split('/')
      const parent = parts.length >= 2 ? parts[parts.length - 2] : ''
      p.display_name = parent ? `${parent}/${p.display_name}` : p.display_name
    }
  }

  projects.sort(
    (a, b) => new Date(b.last_active).getTime() - new Date(a.last_active).getTime(),
  )

  return NextResponse.json({ projects })
}
