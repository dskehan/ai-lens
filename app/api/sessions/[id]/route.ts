import { NextResponse } from 'next/server'
import { getAllSessions, estimateCost } from '@/lib/unified-reader'

export const dynamic = 'force-dynamic'

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const sessions = await getAllSessions()
  const resolved = sessions.find(s => s.session_id === id)

  if (!resolved) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 })
  }

  const estimated_cost = estimateCost(resolved)
  return NextResponse.json({ session: { ...resolved, estimated_cost } })
}
