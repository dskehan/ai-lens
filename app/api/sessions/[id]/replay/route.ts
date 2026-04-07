import { NextResponse } from 'next/server'
import { findAndParseReplay } from '@/lib/unified-reader'

export const dynamic = 'force-dynamic'

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const replay = await findAndParseReplay(id)

  if (!replay) {
    return NextResponse.json({ error: 'Session replay not found' }, { status: 404 })
  }

  return NextResponse.json(replay)
}
