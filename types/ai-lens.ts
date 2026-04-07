// ── SQLite row types ──

export interface ThreadRow {
  id: string
  rollout_path: string
  created_at: number
  updated_at: number
  source: string
  model_provider: string
  cwd: string
  title: string
  sandbox_policy: string
  approval_mode: string
  tokens_used: number
  has_user_event: number
  archived: number
  archived_at: number | null
  git_sha: string | null
  git_branch: string | null
  git_origin_url: string | null
  cli_version: string
  first_user_message: string
  agent_nickname: string | null
  agent_role: string | null
  memory_mode: string
  model: string | null
  reasoning_effort: string | null
  agent_path: string | null
}

// ── Session types ──

export interface SessionMeta {
  session_id: string
  project_path: string
  title: string
  start_time: string
  updated_time: string
  duration_minutes: number
  source: string
  model: string | null
  cli_version: string
  git_branch: string | null
  approval_mode: string
  rollout_path: string
  input_tokens: number
  output_tokens: number
  cached_input_tokens: number
  reasoning_output_tokens: number
  total_tokens_used: number
  first_prompt: string
  user_message_count: number
  assistant_message_count: number
  tool_counts: Record<string, number>
  uses_mcp: boolean
  has_compaction: boolean
  has_reasoning: boolean
  is_multi_agent: boolean
  originator: string | null
  session_source: SessionSource
}

export type SessionSource = 'claude-code' | 'codex'

export interface SessionEnriched extends SessionMeta {
  estimated_cost: number
  linked_sessions?: LinkedSession[]
}

export interface LinkedSession {
  session_id: string
  source: SessionSource
  title: string
  estimated_cost: number
  total_tokens: number
}

export interface SessionChain {
  chain_id: string
  sessions: SessionEnriched[]
  total_cost: number
  total_tokens: number
  sources: SessionSource[]
  start_time: string
  end_time: string
}

// ── Token / usage types ──

export interface TurnUsage {
  input_tokens: number
  output_tokens: number
  cached_input_tokens: number
  reasoning_output_tokens: number
  total_tokens: number
  /** Compat alias used by token-accumulation-chart */
  cache_read_input_tokens: number
}

export interface RateLimits {
  primary: { used_percent: number; window_minutes: number }
  secondary: { used_percent: number; window_minutes: number }
  plan_type: string
}

// ── Replay types ──

export interface ToolCall {
  id: string
  name: string
  input: Record<string, unknown>
  result?: string
  is_error?: boolean
}

export interface ReplayTurn {
  uuid: string
  type: 'user' | 'assistant'
  timestamp: string
  model?: string
  usage?: TurnUsage
  text?: string
  tool_calls?: ToolCall[]
  tool_results?: Array<{ tool_use_id: string; content: string; is_error?: boolean }>
  has_reasoning?: boolean
  reasoning_label?: string
  estimated_cost?: number
  turn_duration_ms?: number
}

export interface CompactionEvent {
  uuid: string
  timestamp: string
  turn_index: number
}

export interface CodexReplayData {
  session_id: string
  model?: string
  cwd?: string
  cli_version?: string
  turns: ReplayTurn[]
  compactions: CompactionEvent[]
  total_cost: number
}

// ── Aggregate / analytics types ──

export interface DailyActivity {
  date: string
  messageCount: number
  sessionCount: number
  toolCallCount: number
}

export interface ModelUsage {
  inputTokens: number
  outputTokens: number
  cachedInputTokens: number
  reasoningOutputTokens: number
  costUSD: number
}

export interface ModelCostBreakdown {
  model: string
  input_tokens: number
  output_tokens: number
  cached_input_tokens: number
  reasoning_tokens: number
  estimated_cost: number
}

export interface DailyCost {
  date: string
  costs: Record<string, number>
  total: number
}

export interface ProjectCost {
  slug: string
  display_name: string
  estimated_cost: number
  input_tokens: number
  output_tokens: number
}

export interface ProjectSummary {
  slug: string
  project_path: string
  display_name: string
  session_count: number
  total_messages: number
  total_duration_minutes: number
  estimated_cost: number
  input_tokens: number
  output_tokens: number
  cached_input_tokens: number
  reasoning_output_tokens: number
  tool_counts: Record<string, number>
  last_active: string
  first_active: string
  uses_mcp: boolean
  has_reasoning: boolean
  branches: string[]
  sources: string[]
}

export interface CostAnalytics {
  total_cost: number
  models: ModelCostBreakdown[]
  daily: DailyCost[]
  by_project: ProjectCost[]
}

export interface HistoryEntry {
  display: string
  timestamp: number
  project: string
  sessionId?: string
}

// ── Tools analytics types ──

export interface ToolSummary {
  name: string
  category: string
  total_calls: number
  session_count: number
}

export interface McpServerSummary {
  server_name: string
  tools: { name: string; calls: number }[]
  total_calls: number
  session_count: number
}

export interface VersionRecord {
  version: string
  session_count: number
  first_seen: string
  last_seen: string
}

export interface ToolsAnalytics {
  tools: ToolSummary[]
  mcp_servers: McpServerSummary[]
  feature_adoption: Record<string, { sessions: number; percentage: number }>
  versions: VersionRecord[]
  branches: { branch: string; sessions: number }[]
  total_tool_calls: number
}
