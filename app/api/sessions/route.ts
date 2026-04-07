import { NextResponse } from 'next/server'
import { getAllSessions, estimateCost } from '@/lib/unified-reader'
import type { SessionEnriched } from '@/types/ai-lens'

export const dynamic = 'force-dynamic'

export async function GET() {
  const sessions = await getAllSessions()

  const result: SessionEnriched[] = sessions.map(s => ({
    ...s,
    estimated_cost: estimateCost(s),
  }))

  return NextResponse.json({ sessions: result, total: result.length })
}
