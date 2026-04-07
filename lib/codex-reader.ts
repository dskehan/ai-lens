import Database from 'better-sqlite3'
import fs from 'fs/promises'
import path from 'path'
import os from 'os'
import type { ThreadRow, SessionMeta, HistoryEntry } from '@/types/ai-lens'

const CODEX_DIR = path.join(os.homedir(), '.codex')

export function codexPath(...segments: string[]): string {
  return path.join(CODEX_DIR, ...segments)
}

// ── SQLite singleton ──

let _db: Database.Database | null = null

function openDb(): Database.Database | null {
  if (_db) return _db
  const dbPath = codexPath('state_5.sqlite')
  try {
    _db = new Database(dbPath, { readonly: true })
    return _db
  } catch {
    return null
  }
}

// ── Thread queries ──

export function getAllThreads(): ThreadRow[] {
  const db = openDb()
  if (!db) return []
  return db.prepare('SELECT * FROM threads ORDER BY created_at DESC').all() as ThreadRow[]
}

export function getThread(id: string): ThreadRow | null {
  const db = openDb()
  if (!db) return null
  return (db.prepare('SELECT * FROM threads WHERE id = ?').get(id) as ThreadRow) ?? null
}

export function getChildThreadIds(parentId: string): string[] {
  const db = openDb()
  if (!db) return []
  const rows = db
    .prepare('SELECT child_thread_id FROM thread_spawn_edges WHERE parent_thread_id = ?')
    .all(parentId) as Array<{ child_thread_id: string }>
  return rows.map((r) => r.child_thread_id)
}

export function findSessionRollout(sessionId: string): string | null {
  const db = openDb()
  if (!db) return null
  const row = db.prepare('SELECT rollout_path FROM threads WHERE id = ?').get(sessionId) as
    | { rollout_path: string }
    | undefined
  if (!row) return null
  const p = row.rollout_path.startsWith('/') ? row.rollout_path : codexPath(row.rollout_path)
  return p
}

// ── JSONL helpers ──

export async function readJSONLLines(
  filePath: string,
  cb: (line: Record<string, unknown>) => void,
): Promise<void> {
  let raw: string
  try {
    raw = await fs.readFile(filePath, 'utf-8')
  } catch {
    return
  }
  for (const line of raw.split('\n')) {
    if (!line.trim()) continue
    try {
      cb(JSON.parse(line))
    } catch {
      // skip malformed
    }
  }
}

// ── Rollout enrichment ──

interface RolloutEnrichment {
  input_tokens: number
  output_tokens: number
  cached_input_tokens: number
  reasoning_output_tokens: number
  user_message_count: number
  assistant_message_count: number
  tool_counts: Record<string, number>
  uses_mcp: boolean
  has_compaction: boolean
  has_reasoning: boolean
  model: string | null
  originator: string | null
}

async function enrichSessionFromRollout(rolloutPath: string): Promise<RolloutEnrichment> {
  const result: RolloutEnrichment = {
    input_tokens: 0,
    output_tokens: 0,
    cached_input_tokens: 0,
    reasoning_output_tokens: 0,
    user_message_count: 0,
    assistant_message_count: 0,
    tool_counts: {},
    uses_mcp: false,
    has_compaction: false,
    has_reasoning: false,
    model: null,
    originator: null,
  }

  await readJSONLLines(rolloutPath, (line) => {
    const type = line.type as string
    const payload = line.payload as Record<string, unknown> | undefined

    // Extract model from session_meta or turn_context
    if (type === 'session_meta' && payload) {
      const m = payload.model as string | undefined
      if (m && !result.model) result.model = m
      const o = payload.originator as string | undefined
      if (o && !result.originator) result.originator = o
    } else if (type === 'turn_context' && payload) {
      const m = payload.model as string | undefined
      if (m && !result.model) result.model = m
    }

    if (type === 'event_msg' && payload) {
      const subtype = payload.type as string

      if (subtype === 'token_count' && payload.info) {
        const info = payload.info as Record<string, unknown>
        const total = info.total_token_usage as Record<string, number> | undefined
        if (total) {
          result.input_tokens = total.input_tokens ?? 0
          result.output_tokens = total.output_tokens ?? 0
          result.cached_input_tokens = total.cached_input_tokens ?? 0
          result.reasoning_output_tokens = total.reasoning_output_tokens ?? 0
        }
      } else if (subtype === 'user_message') {
        result.user_message_count++
      } else if (subtype === 'agent_message') {
        result.assistant_message_count++
      } else if (subtype === 'agent_reasoning') {
        result.has_reasoning = true
      } else if (subtype === 'context_compacted') {
        result.has_compaction = true
      }
    } else if (type === 'response_item' && payload) {
      const subtype = payload.type as string
      if (subtype === 'function_call') {
        const name = payload.name as string
        result.tool_counts[name] = (result.tool_counts[name] ?? 0) + 1
        if (name.startsWith('mcp__')) result.uses_mcp = true
      }
    }
  })

  return result
}

// ── Session assembly ──

function threadToSessionMeta(row: ThreadRow, enrichment?: RolloutEnrichment): SessionMeta {
  const startMs = row.created_at * 1000
  const endMs = row.updated_at * 1000
  const durationMinutes = (endMs - startMs) / 60_000

  const firstPrompt = row.first_user_message || row.title || ''

  return {
    session_id: row.id,
    project_path: row.cwd,
    title: row.title,
    start_time: new Date(startMs).toISOString(),
    updated_time: new Date(endMs).toISOString(),
    duration_minutes: Math.max(0, durationMinutes),
    source: row.source,
    model: row.model ?? enrichment?.model ?? null,
    cli_version: row.cli_version,
    git_branch: row.git_branch,
    approval_mode: row.approval_mode,
    rollout_path: row.rollout_path,
    input_tokens: enrichment?.input_tokens ?? 0,
    output_tokens: enrichment?.output_tokens ?? 0,
    cached_input_tokens: enrichment?.cached_input_tokens ?? 0,
    reasoning_output_tokens: enrichment?.reasoning_output_tokens ?? 0,
    total_tokens_used: row.tokens_used,
    first_prompt: firstPrompt.slice(0, 500),
    user_message_count: enrichment?.user_message_count ?? 0,
    assistant_message_count: enrichment?.assistant_message_count ?? 0,
    tool_counts: enrichment?.tool_counts ?? {},
    uses_mcp: enrichment?.uses_mcp ?? false,
    has_compaction: enrichment?.has_compaction ?? false,
    has_reasoning: enrichment?.has_reasoning ?? false,
    is_multi_agent: getChildThreadIds(row.id).length > 0,
    originator: enrichment?.originator ?? null,
    session_source: 'codex',
  }
}

async function loadThreadNames(): Promise<Map<string, string>> {
  const names = new Map<string, string>()
  await readJSONLLines(codexPath('session_index.jsonl'), (line) => {
    const id = line.id as string
    const name = line.thread_name as string
    if (id && name) names.set(id, name)
  })
  return names
}

export async function getSessions(): Promise<SessionMeta[]> {
  const threads = getAllThreads()
  const threadNames = await loadThreadNames()
  const sessions = await Promise.all(
    threads.map(async (row) => {
      const rolloutPath = row.rollout_path.startsWith('/')
        ? row.rollout_path
        : codexPath(row.rollout_path)
      let enrichment: RolloutEnrichment | undefined
      try {
        await fs.access(rolloutPath)
        enrichment = await enrichSessionFromRollout(rolloutPath)
      } catch {
        // rollout file not accessible
      }
      const meta = threadToSessionMeta(row, enrichment)
      const threadName = threadNames.get(row.id)
      if (threadName) meta.title = threadName
      return meta
    }),
  )
  return sessions
}

// ── History ──

export async function readHistory(limit = 200): Promise<HistoryEntry[]> {
  const entries: HistoryEntry[] = []
  await readJSONLLines(codexPath('history.jsonl'), (line) => {
    entries.push({
      display: (line.text as string) ?? '',
      timestamp: (line.ts as number) ?? 0,
      project: '',
      sessionId: line.session_id as string | undefined,
    })
  })
  return entries.slice(-limit).reverse()
}

// ── Storage ──

export async function getCodexStorageBytes(): Promise<number> {
  let total = 0
  async function walk(dir: string) {
    let names: string[]
    try {
      names = await fs.readdir(dir)
    } catch {
      return
    }
    for (const name of names) {
      const full = path.join(dir, name)
      try {
        const s = await fs.stat(full)
        if (s.isDirectory()) {
          await walk(full)
        } else {
          total += s.size
        }
      } catch {
        // skip
      }
    }
  }
  await walk(CODEX_DIR)
  return total
}
