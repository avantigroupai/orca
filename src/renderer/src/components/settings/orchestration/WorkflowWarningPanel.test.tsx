// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { WorkflowWarningPanel } from './WorkflowWarningPanel'

afterEach(() => {
  cleanup()
})

describe('workflow warning panel', () => {
  it('shows a clear preview, then a warning that does not say the run stopped', () => {
    render(<WorkflowWarningPanel />)
    expect(
      screen.getByRole('region', { name: 'Warning status' }).getAttribute('data-warning-state')
    ).toBe('clear')
    expect(screen.getByText('No threshold has been crossed.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Elapsed minutes'), { target: { value: '100' } })
    expect(
      screen.getByRole('region', { name: 'Warning status' }).getAttribute('data-warning-state')
    ).toBe('warning')
    expect(screen.getByText(/Time crossed 90 minutes/)).toBeTruthy()
    expect(screen.getByText(/do not stop it/)).toBeTruthy()
    expect(screen.queryByText(/stopped/i)).toBeNull()
  })

  it('uses the run block when that scope is selected and rejects a bad amount', () => {
    render(
      <WorkflowWarningPanel initialScope="run" initialElapsedMinutes="20" initialCostUsd="2" />
    )
    expect(screen.getByText('15 minutes, $1.00')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Cost USD'), { target: { value: '1.234' } })
    expect(screen.getByRole('alert').textContent).toMatch(/2 decimals/)
  })

  it('insets the scope select chevron in both themes', () => {
    render(<WorkflowWarningPanel />)
    const select = screen.getByLabelText('Which limits to preview')
    expect(select.className).toContain('appearance-none')
    expect(select.hasAttribute('data-workflow-warning-select')).toBe(true)
  })
})
