import { expect, it } from 'vitest'
import { OrchestrationError } from '../../../../../../orchestration/orchestration-error'
import { applyCrossProviderFallbackToWorkerStart } from './worker-start-cross-provider-fallback'
import type { ProviderRateLimits } from '../../../../../../../../shared/agent-usage/rate-limits/rate-limit-types'

function limits(
  provider: ProviderRateLimits['provider'],
  weekly: number,
  session = 10
): ProviderRateLimits {
  const window = (usedPercent: number, windowMinutes: number) => ({
    usedPercent,
    windowMinutes,
    resetsAt: null,
    resetDescription: null
  })
  return {
    provider,
    session: window(session, 300),
    weekly: window(weekly, 10080),
    updatedAt: 1,
    error: null,
    status: 'ok'
  }
}

it('switches the worker start to the next provider and records the handover', async () => {
  const runtime = {
    requireStore: () => ({
      getSettings: () => ({
        crossProviderFallbackChain: ['claude', 'grok', 'codex'],
        disabledTuiAgents: []
      })
    }),
    getUsageRateLimits: () => ({
      getState: async () => ({
        claude: limits('claude', 100),
        grok: limits('grok', 20)
      })
    })
  }
  const result = await applyCrossProviderFallbackToWorkerStart(runtime, {
    agent: 'claude',
    spec: 'Ship the fallback chain.'
  })
  expect(result.params.agent).toBe('grok')
  expect(result.params.spec).toContain('Ship the fallback chain.')
  expect(result.failover).toMatchObject({
    from: 'claude',
    to: 'grok',
    reason: 'weekly-limit',
    kind: 'cross-provider-failover'
  })
})

it('fails the start when the whole chain is exhausted', async () => {
  const runtime = {
    requireStore: () => ({
      getSettings: () => ({
        crossProviderFallbackChain: ['claude', 'grok']
      })
    }),
    getUsageRateLimits: () => ({
      getState: async () => ({
        claude: limits('claude', 100),
        grok: limits('grok', 100, 100)
      })
    })
  }
  await expect(
    applyCrossProviderFallbackToWorkerStart(runtime, { agent: 'claude', spec: 'Keep going.' })
  ).rejects.toBeInstanceOf(OrchestrationError)
  await expect(
    applyCrossProviderFallbackToWorkerStart(runtime, { agent: 'claude', spec: 'Keep going.' })
  ).rejects.toMatchObject({ code: 'cross_provider_fallback_exhausted' })
})

it('does not switch a provider outside the chain or a reopen of the same terminal', async () => {
  const runtime = {
    requireStore: () => ({
      getSettings: () => ({ crossProviderFallbackChain: ['claude', 'grok'] })
    }),
    getUsageRateLimits: () => ({
      getState: async () => ({ claude: limits('claude', 100) })
    })
  }
  const outside = await applyCrossProviderFallbackToWorkerStart(runtime, { agent: 'opencode' })
  expect(outside.params.agent).toBe('opencode')
  expect(outside.failover).toBeUndefined()
  const reopened = await applyCrossProviderFallbackToWorkerStart(
    runtime,
    { agent: 'claude', spec: 'Continue.' },
    { reopensTerminal: true }
  )
  expect(reopened.params.agent).toBe('claude')
  expect(reopened.params.spec).toBe('Continue.')
})
