// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { CrossProviderFailoverEvent } from '../../../../../shared/orchestration/cross-provider-fallback/cross-provider-fallback'
import { CrossProviderFallbackSettings } from './CrossProviderFallbackSettings'

afterEach(() => {
  cleanup()
})

const event: CrossProviderFailoverEvent = {
  kind: 'cross-provider-failover',
  from: 'claude',
  to: 'grok',
  reason: 'weekly-limit',
  attempt: 2,
  maxAttempts: 4,
  message: "Claude's plan ran out (weekly limit), so Grok took over.",
  handover: "Claude's plan ran out (weekly limit), so Grok took over."
}

it('renders the chain, an inset select, and a failover status', () => {
  const onChange = vi.fn()
  render(
    <CrossProviderFallbackSettings
      chain={['claude', 'grok', 'codex']}
      status={{ kind: 'failover', event }}
      onChange={onChange}
    />
  )
  expect(screen.getByRole('heading', { name: 'Cross-provider fallback' })).toBeTruthy()
  expect(screen.getByText('Claude')).toBeTruthy()
  expect(screen.getByText('Grok')).toBeTruthy()
  expect(screen.getByText('Codex')).toBeTruthy()
  expect(screen.getByRole('status').textContent).toContain(
    "Claude's plan ran out (weekly limit), so Grok took over."
  )
  expect(screen.getByRole('status').textContent).toContain('weekly-limit')
  const select = screen.getByLabelText('Add a provider')
  expect(select.tagName).toBe('SELECT')
  const style = (select as HTMLSelectElement).style
  expect(style.appearance).toBe('none')
  expect(style.backgroundPosition).toBe('right 14px center')
  expect(Number.parseFloat(style.paddingRight)).toBeGreaterThanOrEqual(36)
  expect(select.parentElement?.querySelector('svg')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Move Grok earlier' }))
  expect(onChange).toHaveBeenCalledWith(['grok', 'claude', 'codex'])
})

it('renders the exhausted state and adds the selected provider', () => {
  const onChange = vi.fn()
  render(
    <CrossProviderFallbackSettings
      chain={['claude']}
      status={{
        kind: 'exhausted',
        message: 'Every provider in the fallback chain is unavailable (Claude: weekly-limit).'
      }}
      onChange={onChange}
    />
  )
  expect(screen.getByRole('status').textContent).toContain('unavailable')
  fireEvent.click(screen.getByRole('button', { name: 'Add' }))
  expect(onChange).toHaveBeenCalledWith(['claude', 'grok'])
})
