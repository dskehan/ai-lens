import { getSessions as getCodexSessions, getCodexStorageBytes, findSessionRollout } from './codex-reader'
import { getSessions as getClaudeRawSessions, getClaudeStorageBytes, findSessionJSONL } from './claude-reader'
import { estimateCostFromSessionMeta as codexCost } from './pricing'
import { estimateCostFromSessionMeta as claudeCost } from './claude-pricing'
import { parseSessionReplay as parseCodexReplay } from './replay-parser'
import { parseSessionReplay as parseClaudeReplay } from './claude-replay-parser'
import type { SessionMeta, SessionEnriched, SessionSource, SessionChain, LinkedSession } from '@/types/ai-lens'
import type { SessionMeta as ClaudeSessionMeta } from '@/types/claude'

function convertClaudeSession(s: ClaudeSessionMeta): SessionMeta {
  return {
    session_id: s.session_id,
    project_path: s.project_path ?? '',
    title: '',
    start_time: s.start_time,
    updated_time: s.start_time,
    duration_minutes: s.duration_minutes ?? 0,
    source: 'cli',
    model: null,
    cli_version: '',
    git_branch: null,
    approval_mode: '',
    rollout_path: '',
    input_tokens: s.input_tokens ?? 0,
    output_tokens: s.output_tokens ?? 0,
    cached_input_tokens: s.cache_read_input_tokens ?? 0,
    reasoning_output_tokens: 0,
    total_tokens_used: (s.input_tokens ?? 0) + (s.output_tokens ?? 0),
    first_prompt: s.first_prompt ?? '',
    user_message_count: s.user_message_count ?? 0,
    assistant_message_count: s.assistant_message_count ?? 0,
    tool_counts: s.tool_counts ?? {},
    uses_mcp: s.uses_mcp ?? false,
    has_compaction: false,
    has_reasoning: false,
    is_multi_agent: s.uses_task_agent ?? false,
    originator: 'Claude Code',
    session_source: 'claude-code',
  }
}

export async function getAllSessions(): Promise<SessionMeta[]> {
  const [codexSessions, claudeRaw] = await Promise.all([
    getCodexSessions().catch(() => [] as SessionMeta[]),
    getClaudeRawSessions().catch(() => [] as ClaudeSessionMeta[]),
  ])

  codexSessions.forEach(s => { s.session_source = 'codex' })

  const claudeSessions = claudeRaw.map(convertClaudeSession)

  const all = [...codexSessions, ...claudeSessions]
  all.sort((a, b) => new Date(b.start_time).getTime() - new Date(a.start_time).getTime())
  return all
}

export function estimateCost(session: SessionMeta): number {
  if (session.session_source === 'claude-code') {
    return claudeCost(
      'claude-opus-4-6',
      session.input_tokens,
      session.output_tokens,
    )
  }
  return codexCost(
    session.model ?? 'gpt-5.3-codex',
    session.input_tokens,
    session.output_tokens,
    session.cached_input_tokens,
    session.reasoning_output_tokens,
  )
}

export async function enrichSessions(sessions: SessionMeta[]): Promise<SessionEnriched[]> {
  return sessions.map(s => ({
    ...s,
    estimated_cost: estimateCost(s),
  }))
}

export async function getTotalStorageBytes(): Promise<{ codex: number; claude: number; total: number }> {
  const [codex, claude] = await Promise.all([
    getCodexStorageBytes().catch(() => 0),
    getClaudeStorageBytes().catch(() => 0),
  ])
  return { codex, claude, total: codex + claude }
}

// ── Replay routing ──

export async function findAndParseReplay(sessionId: string) {
  // Try codex first
  const codexPath = findSessionRollout(sessionId)
  if (codexPath) {
    const replay = await parseCodexReplay(codexPath, sessionId)
    return { ...replay, session_source: 'codex' as SessionSource }
  }

  // Try claude
  const claudePath = await findSessionJSONL(sessionId)
  if (claudePath) {
    const replay = await parseClaudeReplay(claudePath, sessionId)
    return { ...replay, session_source: 'claude-code' as SessionSource }
  }

  return null
}

// ── Chain detection ──

export async function detectChains(sessions: SessionEnriched[]): Promise<SessionChain[]> {
  const chains: SessionChain[] = []
  const claudeSessions = sessions.filter(s => s.session_source === 'claude-code')
  const codexSessions = sessions.filter(s => s.session_source === 'codex')

  for (const cc of claudeSessions) {
    // Check if this CC session has codex-related tool calls
    const hasCodexCalls = Object.keys(cc.tool_counts).some(t =>
      t.toLowerCase().includes('codex') || t === 'Bash'
    )
    if (!hasCodexCalls) continue

    // Find codex sessions that overlap in time with this CC session
    const ccStart = new Date(cc.start_time).getTime()
    const ccEnd = new Date(cc.updated_time).getTime() || ccStart + cc.duration_minutes * 60000

    const linked = codexSessions.filter(cx => {
      const cxStart = new Date(cx.start_time).getTime()
      return cxStart >= ccStart && cxStart <= ccEnd
    })

    if (linked.length > 0) {
      const allInChain = [cc, ...linked]
      chains.push({
        chain_id: `chain-${cc.session_id}`,
        sessions: allInChain,
        total_cost: allInChain.reduce((s, x) => s + x.estimated_cost, 0),
        total_tokens: allInChain.reduce((s, x) => s + x.total_tokens_used, 0),
        sources: ['claude-code', 'codex'],
        start_time: cc.start_time,
        end_time: linked[linked.length - 1].updated_time || cc.updated_time,
      })
    }
  }

  return chains
}

// Re-export individual readers for direct access
export { getCodexStorageBytes, getClaudeStorageBytes }
export { findSessionRollout } from './codex-reader'
export { findSessionJSONL } from './claude-reader'
