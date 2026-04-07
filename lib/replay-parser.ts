import { readJSONLLines } from '@/lib/codex-reader'
import { estimateCostFromUsage } from '@/lib/pricing'
import type { ReplayTurn, CompactionEvent, CodexReplayData, TurnUsage, ToolCall } from '@/types/ai-lens'

interface PendingTurn {
  turnId: string
  timestamp: string
  model?: string
  userText: string
  assistantText: string
  reasoningLabel?: string
  toolCalls: ToolCall[]
  pendingCalls: Map<string, ToolCall>
  usage?: TurnUsage
}

export async function parseSessionReplay(
  jsonlPath: string,
  sessionId: string,
): Promise<CodexReplayData> {
  const turns: ReplayTurn[] = []
  const compactions: CompactionEvent[] = []
  let totalCost = 0
  let sessionModel: string | undefined
  let sessionCwd: string | undefined
  let sessionCliVersion: string | undefined
  let currentModel: string | undefined

  let pending: PendingTurn | null = null
  let turnIndex = 0

  function finalizeTurn() {
    if (!pending) return

    if (pending.userText) {
      turns.push({
        uuid: `${pending.turnId}-user`,
        type: 'user',
        timestamp: pending.timestamp,
        text: pending.userText,
      })
    }

    const model = pending.model ?? currentModel ?? sessionModel ?? ''
    const cost = pending.usage ? estimateCostFromUsage(model, pending.usage) : 0
    totalCost += cost

    turns.push({
      uuid: `${pending.turnId}-assistant`,
      type: 'assistant',
      timestamp: pending.timestamp,
      model,
      usage: pending.usage,
      text: pending.assistantText || undefined,
      tool_calls: pending.toolCalls.length > 0 ? pending.toolCalls : undefined,
      has_reasoning: !!pending.reasoningLabel,
      reasoning_label: pending.reasoningLabel,
      estimated_cost: cost,
    })

    turnIndex++
    pending = null
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const lines: any[] = []
  await readJSONLLines(jsonlPath, (line) => lines.push(line))

  for (const line of lines) {
    const type = line.type as string
    const payload = line.payload as Record<string, unknown> | undefined
    const ts = (line.timestamp as string) ?? ''

    if (type === 'session_meta' && payload) {
      sessionModel = payload.model as string | undefined
      sessionCwd = payload.cwd as string | undefined
      sessionCliVersion = payload.cli_version as string | undefined
      continue
    }

    if (type === 'turn_context' && payload) {
      currentModel = payload.model as string | undefined
      continue
    }

    if (type !== 'event_msg' && type !== 'response_item') continue
    if (!payload) continue

    const subtype = payload.type as string

    // Helper: ensure a pending turn exists (for formats without task_started)
    function ensurePending() {
      if (!pending) {
        pending = {
          turnId: `turn-${turnIndex}`,
          timestamp: ts,
          model: currentModel,
          userText: '',
          assistantText: '',
          toolCalls: [],
          pendingCalls: new Map(),
        }
      }
    }

    if (type === 'event_msg') {
      if (subtype === 'task_started') {
        if (pending) finalizeTurn()
        pending = {
          turnId: (payload.turn_id as string) ?? `turn-${turnIndex}`,
          timestamp: ts,
          model: currentModel,
          userText: '',
          assistantText: '',
          toolCalls: [],
          pendingCalls: new Map(),
        }
      } else if (subtype === 'user_message') {
        // In older format without task_started, user_message starts a new turn
        if (pending && (pending.userText || pending.assistantText)) finalizeTurn()
        ensurePending()
        pending!.userText = (payload.message as string) ?? ''
      } else if (subtype === 'agent_message') {
        ensurePending()
        const msg = (payload.message as string) ?? ''
        if (pending!.assistantText) pending!.assistantText += '\n' + msg
        else pending!.assistantText = msg
      } else if (subtype === 'agent_reasoning') {
        ensurePending()
        pending!.reasoningLabel = (payload.text as string) ?? ''
      } else if (subtype === 'token_count' && payload.info) {
        ensurePending()
        const info = payload.info as Record<string, unknown>
        const last = info.last_token_usage as Record<string, number> | undefined
        if (last) {
          pending!.usage = {
            input_tokens: last.input_tokens ?? 0,
            output_tokens: last.output_tokens ?? 0,
            cached_input_tokens: last.cached_input_tokens ?? 0,
            reasoning_output_tokens: last.reasoning_output_tokens ?? 0,
            total_tokens: last.total_tokens ?? 0,
            cache_read_input_tokens: last.cached_input_tokens ?? 0,
          }
        }
      } else if (subtype === 'exec_command_end' && pending) {
        const callId = payload.call_id as string
        const call = pending.pendingCalls.get(callId)
        if (call) {
          call.result = (payload.aggregated_output as string) ?? (payload.stdout as string) ?? ''
          pending.pendingCalls.delete(callId)
        }
      } else if (subtype === 'patch_apply_end' && pending) {
        const callId = payload.call_id as string
        const call = pending.pendingCalls.get(callId)
        if (call) {
          call.result = (payload.stdout as string) ?? ''
          call.is_error = !(payload.success as boolean)
          pending.pendingCalls.delete(callId)
        }
      } else if (subtype === 'mcp_tool_call_end' && pending) {
        const callId = payload.call_id as string
        const call = pending.pendingCalls.get(callId)
        if (call) {
          const result = payload.result as Record<string, unknown> | undefined
          if (result?.Ok) {
            const ok = result.Ok as Record<string, unknown>
            const content = ok.content as Array<{ text?: string }> | undefined
            call.result = content?.map((c) => c.text ?? '').join('\n') ?? ''
            call.is_error = ok.isError as boolean | undefined
          }
          pending.pendingCalls.delete(callId)
        }
      } else if (subtype === 'context_compacted') {
        compactions.push({
          uuid: `compaction-${turnIndex}`,
          timestamp: ts,
          turn_index: turnIndex,
        })
      } else if (subtype === 'task_complete' || subtype === 'turn_aborted') {
        finalizeTurn()
      }
    }

    if (type === 'response_item') {
      if (subtype === 'function_call') {
        ensurePending()
        const callId = (payload.call_id as string) ?? ''
        const name = (payload.name as string) ?? ''
        let input: Record<string, unknown> = {}
        try {
          input = JSON.parse((payload.arguments as string) ?? '{}')
        } catch {
          input = { raw: payload.arguments }
        }
        const call: ToolCall = { id: callId, name, input }
        pending!.toolCalls.push(call)
        pending!.pendingCalls.set(callId, call)
      }
    }
  }

  if (pending) finalizeTurn()

  return {
    session_id: sessionId,
    model: sessionModel ?? currentModel,
    cwd: sessionCwd,
    cli_version: sessionCliVersion,
    turns,
    compactions,
    total_cost: totalCost,
  }
}
