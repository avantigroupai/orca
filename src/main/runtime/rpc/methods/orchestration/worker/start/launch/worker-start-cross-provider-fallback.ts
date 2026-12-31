import type { ProviderRateLimits } from '../../../../../../../../shared/agent-usage/rate-limits/rate-limit-types'
import {
  CROSS_PROVIDER_FALLBACK_PROVIDERS,
  isCrossProviderFallbackProvider,
  quotaReadingFromProviderLimits,
  selectCrossProviderFallback,
  type CrossProviderFailoverEvent,
  type CrossProviderFallbackProvider,
  type ProviderQuotaReading
} from '../../../../../../../../shared/orchestration/cross-provider-fallback/cross-provider-fallback'
import { OrchestrationError } from '../../../../../../orchestration/orchestration-error'

type QuotaState = Partial<Record<CrossProviderFallbackProvider, ProviderRateLimits | null>>

type FallbackSettings = {
  crossProviderFallbackChain?: readonly string[]
  disabledTuiAgents?: readonly string[]
}

type FallbackRuntime = {
  requireStore?: () => { getSettings(): FallbackSettings }
  getUsageRateLimits?: () => { getState(): Promise<QuotaState> } | null
}

export async function applyCrossProviderFallbackToWorkerStart<
  T extends { agent?: string; spec?: string; terminal?: string }
>(
  runtime: FallbackRuntime,
  params: T,
  options?: { reopensTerminal?: boolean }
): Promise<{ params: T; failover?: CrossProviderFailoverEvent }> {
  if (options?.reopensTerminal || params.terminal || !params.agent) {
    return { params }
  }
  const settings = runtime.requireStore?.().getSettings()
  const chain = settings?.crossProviderFallbackChain
  if (!chain || chain.length < 2 || !isCrossProviderFallbackProvider(params.agent)) {
    return { params }
  }
  if (!chain.includes(params.agent)) {
    return { params }
  }
  let quotas: Partial<Record<CrossProviderFallbackProvider, ProviderQuotaReading>> = {}
  try {
    const state = await runtime.getUsageRateLimits?.()?.getState()
    quotas = readingsFromState(state)
  } catch (error) {
    console.warn('[orchestration] cross-provider fallback skipped; usage could not be read', error)
    return { params }
  }
  const decision = selectCrossProviderFallback({
    chain,
    current: params.agent,
    quotas,
    disabled: settings?.disabledTuiAgents,
    spec: params.spec
  })
  if (decision.kind === 'unchanged') {
    return { params }
  }
  if (decision.kind === 'exhausted') {
    throw new OrchestrationError(decision.code, decision.message, {
      attempted: decision.attempted
    })
  }
  console.info('[orchestration] cross-provider failover', decision.event.message)
  return {
    failover: decision.event,
    params: {
      ...params,
      agent: decision.event.to,
      ...(decision.spec !== undefined ? { spec: decision.spec } : {})
    }
  }
}

function readingsFromState(
  state: QuotaState | undefined
): Partial<Record<CrossProviderFallbackProvider, ProviderQuotaReading>> {
  const quotas: Partial<Record<CrossProviderFallbackProvider, ProviderQuotaReading>> = {}
  if (!state) {
    return quotas
  }
  for (const provider of CROSS_PROVIDER_FALLBACK_PROVIDERS) {
    const reading = quotaReadingFromProviderLimits(state[provider])
    if (reading) {
      quotas[provider] = reading
    }
  }
  return quotas
}
