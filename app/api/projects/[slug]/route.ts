import { NextResponse } from 'next/server'
import { getAllSessions } from '@/lib/unified-reader'
import { estimateCost } from '@/lib/unified-reader'
import { projectDisplayName } from '@/lib/decode'
import type { SessionEnriched } from '@/types/ai-lens'

export const dynamic = 'force-dynamic'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params
  const projectPath = decodeURIComponent(slug)
  const sessions = await getAllSessions()

  const matched = sessions.filter((s) => s.project_path === projectPath)

  if (matched.length === 0) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  const tool_counts: Record<string, number> = {}
  const branchTurns: Record<string, number> = {}
  const cost_by_session: Array<{ session_id: string; start_time: string; cost: number; messages: number }> = []

  const enrichedSessions: SessionEnriched[] = matched.map((session) => {
    const cost = estimateCost(session)

    // Merge tool_counts
    for (const [tool, count] of Object.entries(session.tool_counts)) {
      tool_counts[tool] = (tool_counts[tool] ?? 0) + count
    }

    // Track branch turn counts
    if (session.git_branch) {
      const turns = session.user_message_count + session.assistant_message_count
      branchTurns[session.git_branch] = (branchTurns[session.git_branch] ?? 0) + turns
    }

    cost_by_session.push({
      session_id: session.session_id,
      start_time: session.start_time,
      cost,
      messages: session.user_message_count + session.assistant_message_count,
    })

    return { ...session, estimated_cost: cost }
  })

  const branches = Object.entries(branchTurns).map(([branch, turns]) => ({ branch, turns }))

  return NextResponse.json({
    project_path: projectPath,
    display_name: projectDisplayName(projectPath),
    sessions: enrichedSessions,
    tool_counts,
    cost_by_session,
    branches,
  })
}
