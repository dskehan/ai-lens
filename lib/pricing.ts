import type { TurnUsage, ModelUsage } from '@/types/ai-lens'

interface ModelPricing {
  input: number
  output: number
  cachedInput: number
  reasoning: number
}

export const PRICING: Record<string, ModelPricing> = {
  'gpt-5.3-codex': {
    input:       2.00 / 1_000_000,
    output:      8.00 / 1_000_000,
    cachedInput: 1.00 / 1_000_000,
    reasoning:   8.00 / 1_000_000,
  },
  'gpt-5.4': {
    input:       5.00 / 1_000_000,
    output:     15.00 / 1_000_000,
    cachedInput: 2.50 / 1_000_000,
    reasoning:  15.00 / 1_000_000,
  },
  'gpt-5.3-codex-spark': {
    input:       0.50 / 1_000_000,
    output:      1.50 / 1_000_000,
    cachedInput: 0.25 / 1_000_000,
    reasoning:   1.50 / 1_000_000,
  },
  'gpt-5.3': {
    input:       2.00 / 1_000_000,
    output:      8.00 / 1_000_000,
    cachedInput: 1.00 / 1_000_000,
    reasoning:   8.00 / 1_000_000,
  },
  'gpt-5.2-codex': {
    input:       2.00 / 1_000_000,
    output:      8.00 / 1_000_000,
    cachedInput: 1.00 / 1_000_000,
    reasoning:   8.00 / 1_000_000,
  },
  'gpt-5.2': {
    input:       2.00 / 1_000_000,
    output:      8.00 / 1_000_000,
    cachedInput: 1.00 / 1_000_000,
    reasoning:   8.00 / 1_000_000,
  },
  'gpt-5.1-codex-max': {
    input:       2.00 / 1_000_000,
    output:      8.00 / 1_000_000,
    cachedInput: 1.00 / 1_000_000,
    reasoning:   8.00 / 1_000_000,
  },
}

const DEFAULT_MODEL = 'gpt-5.3-codex'

function getPricing(model: string): ModelPricing {
  if (PRICING[model]) return PRICING[model]
  for (const key of Object.keys(PRICING)) {
    if (model.startsWith(key) || key.startsWith(model)) return PRICING[key]
  }
  return PRICING[DEFAULT_MODEL]
}

export function estimateCostFromUsage(model: string, usage: TurnUsage): number {
  const p = getPricing(model)
  const nonCachedInput = usage.input_tokens - usage.cached_input_tokens
  return (
    nonCachedInput * p.input +
    usage.cached_input_tokens * p.cachedInput +
    (usage.output_tokens - usage.reasoning_output_tokens) * p.output +
    usage.reasoning_output_tokens * p.reasoning
  )
}

export function estimateCostFromSessionMeta(
  model: string,
  inputTokens: number,
  outputTokens: number,
  cachedInputTokens: number = 0,
  reasoningOutputTokens: number = 0,
): number {
  const p = getPricing(model)
  const nonCached = inputTokens - cachedInputTokens
  return (
    nonCached * p.input +
    cachedInputTokens * p.cachedInput +
    (outputTokens - reasoningOutputTokens) * p.output +
    reasoningOutputTokens * p.reasoning
  )
}

export function estimateTotalCostFromModel(model: string, usage: ModelUsage): number {
  const p = getPricing(model)
  const nonCached = usage.inputTokens - usage.cachedInputTokens
  return (
    nonCached * p.input +
    usage.cachedInputTokens * p.cachedInput +
    (usage.outputTokens - usage.reasoningOutputTokens) * p.output +
    usage.reasoningOutputTokens * p.reasoning
  )
}

export interface CacheEfficiencyResult {
  savedUSD: number
  hitRate: number
  wouldHavePaidUSD: number
}

export function cacheEfficiency(model: string, usage: ModelUsage): CacheEfficiencyResult {
  const p = getPricing(model)
  const savedUSD = usage.cachedInputTokens * (p.input - p.cachedInput)
  const totalInput = usage.inputTokens
  const hitRate = totalInput > 0 ? usage.cachedInputTokens / totalInput : 0
  const wouldHavePaidUSD = usage.inputTokens * p.input + usage.outputTokens * p.output
  return { savedUSD, hitRate, wouldHavePaidUSD }
}

export { getPricing }
export type { ModelPricing }
