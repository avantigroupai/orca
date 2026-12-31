import * as z from 'zod'
import { overageCarriesTurns } from '../../agent-usage/rate-limits/rate-limit-spent-windows'
import type { ProviderRateLimits } from '../../agent-usage/rate-limits/rate-limit-types'
import { tuiAgentDisplayName } from '../../agent-launch/catalog/tui-agent-display-names'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

/** Providers Orca can meter for quota, weekly, and rate limits and hand a dispatch between. */
export const CROSS_PROVIDER_FALLBACK_PROVIDERS = [
  'claude',
  'grok',
  'codex',
  'antigravity',
  'gemini',
  'cursor',
  'kimi',
  'copilot'
] as const

export type CrossProviderFallbackProvider = (typeof CROSS_PROVIDER_FALLBACK_PROVIDERS)[number]

/** One walk of the chain. A later start cannot retry a provider this dispatch already used. */
export const MAX_CROSS_PROVIDER_FALLBACK_CHAIN = CROSS_PROVIDER_FALLBACK_PROVIDERS.length

export type CrossProviderExhaustionReason = 'quota' | 'weekly-limit' | 'rate-limit'

export type ProviderQuotaReading = {
  sessionUsedPercent?: number | null
  weeklyUsedPercent?: number | null
  monthlyUsedPercent?: number | null
  reported?: CrossProviderExhaustionReason | null
}

export type CrossProviderFailoverEvent = {
  kind: 'cross-provider-failover'
  from: CrossProviderFallbackProvider
  to: CrossProviderFallbackProvider
  reason: CrossProviderExhaustionReason
  attempt: number
  maxAttempts: number
  message: string
  handover: string
}

export type CrossProviderFallbackDecision =
  | { kind: 'unchanged' }
  | { kind: 'failover'; event: CrossProviderFailoverEvent; spec?: string }
  | {
      kind: 'exhausted'
      code: 'cross_provider_fallback_exhausted'
      message: string
      attempted: CrossProviderFallbackProvider[]
    }

export type CrossProviderFallbackSettings = {
  /** Ordered providers. Empty or a single entry leaves dispatch on the requested provider. */
  crossProviderFallbackChain?: CrossProviderFallbackProvider[]
}

const providerEnum = lazyZodSchema(() =>
  z.enum(
    CROSS_PROVIDER_FALLBACK_PROVIDERS as unknown as [
      CrossProviderFallbackProvider,
      ...CrossProviderFallbackProvider[]
    ]
  )
)

export const CrossProviderFallbackChainSchema = lazyZodSchema(() =>
  z
    .array(providerEnum)
    .max(MAX_CROSS_PROVIDER_FALLBACK_CHAIN)
    .superRefine((chain, ctx) => {
      if (new Set(chain).size !== chain.length) {
        ctx.addIssue({
          code: 'custom',
          message: 'Fallback providers must be unique.'
        })
      }
    })
)

export function isCrossProviderFallbackProvider(
  value: string
): value is CrossProviderFallbackProvider {
  return (CROSS_PROVIDER_FALLBACK_PROVIDERS as readonly string[]).includes(value)
}

/** Drops unknown, repeated, and overflow entries so a stored chain cannot break startup. */
export function normalizeCrossProviderFallbackChain(
  value: unknown
): CrossProviderFallbackProvider[] {
  if (!Array.isArray(value)) {
    return []
  }
  const seen = new Set<string>()
  const chain: CrossProviderFallbackProvider[] = []
  for (const entry of value) {
    if (typeof entry !== 'string' || seen.has(entry) || !isCrossProviderFallbackProvider(entry)) {
      continue
    }
    seen.add(entry)
    chain.push(entry)
    if (chain.length >= MAX_CROSS_PROVIDER_FALLBACK_CHAIN) {
      break
    }
  }
  return chain
}

export function providerDisplayName(provider: string): string {
  return tuiAgentDisplayName(provider) ?? provider
}

export function crossProviderFailoverMessage(
  from: string,
  to: string,
  reason: CrossProviderExhaustionReason
): string {
  const why =
    reason === 'weekly-limit' ? 'weekly limit' : reason === 'rate-limit' ? 'rate limit' : 'quota'
  return `${providerDisplayName(from)}'s plan ran out (${why}), so ${providerDisplayName(to)} took over.`
}

export function providerExhaustion(
  reading: ProviderQuotaReading | undefined
): CrossProviderExhaustionReason | null {
  if (!reading) {
    return null
  }
  if (reading.reported) {
    return reading.reported
  }
  if ((reading.weeklyUsedPercent ?? 0) >= 100) {
    return 'weekly-limit'
  }
  if ((reading.monthlyUsedPercent ?? 0) >= 100) {
    return 'quota'
  }
  if ((reading.sessionUsedPercent ?? 0) >= 100) {
    return 'rate-limit'
  }
  return null
}

/** A plan that still has overage room is not exhausted. Missing readings are not exhaustion. */
export function quotaReadingFromProviderLimits(
  limits: ProviderRateLimits | null | undefined
): ProviderQuotaReading | undefined {
  if (!limits) {
    return undefined
  }
  if (limits.usageMetadata?.failureKind === 'rate-limited') {
    return { reported: 'rate-limit' }
  }
  if (limits.status !== 'ok') {
    return undefined
  }
  if (overageCarriesTurns(limits.extraUsage)) {
    return { sessionUsedPercent: 0, weeklyUsedPercent: 0, monthlyUsedPercent: 0 }
  }
  return {
    sessionUsedPercent: limits.session?.usedPercent ?? null,
    weeklyUsedPercent: limits.weekly?.usedPercent ?? null,
    monthlyUsedPercent: limits.monthly?.usedPercent ?? null
  }
}

function handoverText(message: string, spec: string | undefined): string {
  const lead = `${message} Continue the same task. Do not discard the brief below.`
  const body = spec?.trim()
  return body ? `${lead}\n\n${body}` : lead
}

function exhaustedMessage(
  chain: readonly CrossProviderFallbackProvider[],
  quotas: Partial<Record<CrossProviderFallbackProvider, ProviderQuotaReading>>,
  disabled: ReadonlySet<string>
): string {
  const parts = chain.map((provider) => {
    if (disabled.has(provider)) {
      return `${providerDisplayName(provider)}: disabled`
    }
    const reason = providerExhaustion(quotas[provider])
    return `${providerDisplayName(provider)}: ${reason ?? 'unavailable'}`
  })
  return `Every provider in the fallback chain is unavailable (${parts.join(', ')}).`
}

/**
 * Picks the next configured provider after quota, weekly-limit, or rate-limit exhaustion.
 * Each provider is considered at most once. An empty result is an explicit exhausted error.
 */
export function selectCrossProviderFallback(input: {
  chain: readonly string[]
  current?: string | null
  quotas: Partial<Record<CrossProviderFallbackProvider, ProviderQuotaReading>>
  attempted?: readonly string[]
  disabled?: readonly string[]
  spec?: string
}): CrossProviderFallbackDecision {
  const chain = normalizeCrossProviderFallbackChain(input.chain)
  const current = input.current
  if (
    chain.length < 2 ||
    !current ||
    !isCrossProviderFallbackProvider(current) ||
    !chain.includes(current)
  ) {
    return { kind: 'unchanged' }
  }
  const reason = providerExhaustion(input.quotas[current])
  if (!reason) {
    return { kind: 'unchanged' }
  }
  const disabled = new Set(input.disabled ?? [])
  const visited = new Set<string>([current, ...(input.attempted ?? [])])
  const start = chain.indexOf(current)
  const maxAttempts = chain.length
  let considered = 1
  for (let step = 1; step < chain.length; step += 1) {
    considered += 1
    if (considered > maxAttempts) {
      break
    }
    const candidate = chain[(start + step) % chain.length]
    if (!candidate || visited.has(candidate) || disabled.has(candidate)) {
      continue
    }
    visited.add(candidate)
    if (providerExhaustion(input.quotas[candidate])) {
      continue
    }
    const message = crossProviderFailoverMessage(current, candidate, reason)
    const handover = handoverText(message, input.spec)
    return {
      kind: 'failover',
      spec: input.spec === undefined ? undefined : handover,
      event: {
        kind: 'cross-provider-failover',
        from: current,
        to: candidate,
        reason,
        attempt: considered,
        maxAttempts,
        message,
        handover
      }
    }
  }
  return {
    kind: 'exhausted',
    code: 'cross_provider_fallback_exhausted',
    message: exhaustedMessage(chain, input.quotas, disabled),
    attempted: chain.filter((provider) => visited.has(provider))
  }
}
