import { NextResponse } from 'next/server'
import { readHistory } from '@/lib/codex-reader'

export const dynamic = 'force-dynamic'

export async function GET() {
  const entries = await readHistory(500)
  return NextResponse.json({ entries, total: entries.length })
}
