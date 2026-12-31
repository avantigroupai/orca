import { describe, expect, it } from 'vitest'
import {
  CrossProviderFallbackChainSchema,
  quotaReadingFromProviderLimits,
  selectCrossProviderFallback
} from './cross-provider-fallback'
import type { ProviderRateLimits } from '../../agent-usage/rate-limits/rate-limit-types'

const chain = ['claude', 'grok', 'codex', 'antigravity'] as const

function limits(used: { session?: number; weekly?: number; monthly?: number }): ProviderRateLimits {
  const window = (usedPercent: number | undefined) =>
    usedPercent === undefined
      ? null
      : { usedPercent, windowMinutes: 300, resetsAt: null, resetDescription: null }
  return {
    provider: 'claude',
    session: window(used.session),
    weekly: window(used.weekly),
    monthly: window(used.monthly),
    updatedAt: 1,
    error: null,
    status: 'ok'
  }
}

describe('selectCrossProviderFallback', () => {
  it('hands an exhausted provider to the next provider and keeps the brief', () => {
    const decision = selectCrossProviderFallback({
      chain,
      current: 'claude',
      spec: 'Fix the login redirect.',
      quotas: { claude: { weeklyUsedPercent: 100 } }
    })
    expect(decision.kind).toBe('failover')
    if (decision.kind !== 'failover') {
      return
    }
    expect(decision.event).toMatchObject({
      kind: 'cross-provider-failover',
      from: 'claude',
      to: 'grok',
      reason: 'weekly-limit',
      attempt: 2,
      maxAttempts: 4
    })
    expect(decision.event.message).toBe("Claude's plan ran out (weekly limit), so Grok took over.")
    expect(decision.spec).toContain('Fix the login redirect.')
    expect(decision.event.handover).toContain(decision.event.message)
  })

  it('skips an exhausted provider and does not return to one already tried', () => {
    const first = selectCrossProviderFallback({
      chain,
      current: 'claude',
      quotas: {
        claude: { weeklyUsedPercent: 100 },
        grok: { sessionUsedPercent: 100 }
      }
    })
    expect(first.kind).toBe('failover')
    if (first.kind !== 'failover') {
      return
    }
    expect(first.event.to).toBe('codex')
    expect(first.event.reason).toBe('weekly-limit')
    const again = selectCrossProviderFallback({
      chain,
      current: 'codex',
      attempted: ['claude', 'grok', 'codex'],
      quotas: {
        claude: { weeklyUsedPercent: 100 },
        grok: { sessionUsedPercent: 100 },
        codex: { monthlyUsedPercent: 100 }
      }
    })
    expect(again.kind).toBe('failover')
    if (again.kind !== 'failover') {
      return
    }
    expect(again.event.to).toBe('antigravity')
    expect(again.event.from).not.toBe(again.event.to)
    const loop = selectCrossProviderFallback({
      chain,
      current: 'antigravity',
      attempted: ['claude', 'grok', 'codex', 'antigravity'],
      quotas: { antigravity: { reported: 'quota' } }
    })
    expect(loop.kind).toBe('exhausted')
  })

  it('returns an exhausted error when every provider in the chain is unavailable', () => {
    const decision = selectCrossProviderFallback({
      chain: ['claude', 'grok'],
      current: 'claude',
      quotas: {
        claude: { weeklyUsedPercent: 100 },
        grok: { sessionUsedPercent: 100 }
      },
      disabled: ['codex']
    })
    expect(decision).toMatchObject({
      kind: 'exhausted',
      code: 'cross_provider_fallback_exhausted'
    })
    if (decision.kind !== 'exhausted') {
      return
    }
    expect(decision.message).toContain('Claude')
    expect(decision.message).toContain('Grok')
    expect(decision.attempted).toEqual(['claude', 'grok'])
  })

  it('leaves an agent outside the chain, a chain of one, and a provider with room unchanged', () => {
    expect(
      selectCrossProviderFallback({
        chain,
        current: 'opencode',
        quotas: { claude: { weeklyUsedPercent: 100 } }
      }).kind
    ).toBe('unchanged')
    expect(
      selectCrossProviderFallback({
        chain: ['claude'],
        current: 'claude',
        quotas: { claude: { weeklyUsedPercent: 100 } }
      }).kind
    ).toBe('unchanged')
    expect(
      selectCrossProviderFallback({
        chain,
        current: 'claude',
        quotas: { claude: { weeklyUsedPercent: 40, sessionUsedPercent: 10 } }
      }).kind
    ).toBe('unchanged')
  })

  it('treats overage room as still eligible and a rate-limited reading as exhaustion', () => {
    const withOverage = quotaReadingFromProviderLimits({
      ...limits({ weekly: 100 }),
      extraUsage: {
        enabled: true,
        disabledReason: null,
        resetsAt: null,
        unit: 'credits',
        balance: 3,
        unlimited: false
      }
    })
    expect(
      selectCrossProviderFallback({
        chain,
        current: 'claude',
        quotas: withOverage ? { claude: withOverage } : {}
      }).kind
    ).toBe('unchanged')
    expect(
      quotaReadingFromProviderLimits({
        ...limits({}),
        status: 'error',
        error: 'slow down',
        usageMetadata: { failureKind: 'rate-limited' }
      })
    ).toEqual({ reported: 'rate-limit' })
    const rateLimited = selectCrossProviderFallback({
      chain,
      current: 'claude',
      quotas: { claude: { reported: 'rate-limit' }, grok: { sessionUsedPercent: 12 } }
    })
    expect(rateLimited.kind).toBe('failover')
    if (rateLimited.kind === 'failover') {
      expect(rateLimited.event.reason).toBe('rate-limit')
      expect(rateLimited.event.to).toBe('grok')
    }
  })
})

describe('CrossProviderFallbackChainSchema', () => {
  it('accepts an ordered unique chain and rejects duplicates, unknown providers, and overflow', () => {
    expect(CrossProviderFallbackChainSchema.parse(['claude', 'grok', 'codex'])).toEqual([
      'claude',
      'grok',
      'codex'
    ])
    expect(() => CrossProviderFallbackChainSchema.parse(['claude', 'claude'])).toThrow()
    expect(() => CrossProviderFallbackChainSchema.parse(['claude', 'not-a-provider'])).toThrow()
    expect(() =>
      CrossProviderFallbackChainSchema.parse([
        'claude',
        'grok',
        'codex',
        'antigravity',
        'gemini',
        'cursor',
        'kimi',
        'copilot',
        'claude'
      ])
    ).toThrow()
  })
})
