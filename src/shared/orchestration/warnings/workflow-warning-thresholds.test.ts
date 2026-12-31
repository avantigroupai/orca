import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  WORKFLOW_WARNING_EXAMPLE,
  WorkflowWarningError,
  evaluateWorkflowWarnings,
  formatWorkflowWarningText,
  parsePreviewObservation,
  parseWorkflowWarningDocument,
  parseWorkflowWarningObservation,
  resolveWorkflowWarningThresholds
} from './workflow-warning-thresholds'

const review = () =>
  resolveWorkflowWarningThresholds(WORKFLOW_WARNING_EXAMPLE, { workflowId: 'review' })

describe('workflow warning thresholds', () => {
  it('rejects unknown fields, bad amounts, device names, and an empty file', () => {
    expect(() => parseWorkflowWarningDocument({ version: 1, extra: true })).toThrow(
      /unrecognized key/i
    )
    expect(() =>
      parseWorkflowWarningDocument({ version: 1, defaults: { warnCostUsd: 1.001 } })
    ).toThrow(/at most 2 decimals/)
    expect(() =>
      parseWorkflowWarningDocument({ version: 1, defaults: { warnAfterMinutes: 0 } })
    ).toThrow(/warnAfterMinutes/)
    expect(() =>
      parseWorkflowWarningDocument({ version: 1, workflows: { CON: { warnAfterMinutes: 1 } } })
    ).toThrow(WorkflowWarningError)
    expect(() => parseWorkflowWarningDocument({ version: 1 })).toThrow(/Declare defaults/)
    expect(() =>
      parseWorkflowWarningDocument({ version: 2, defaults: { warnAfterMinutes: 1 } })
    ).toThrow(WorkflowWarningError)
  })

  it('uses the named run block alone, otherwise the workflow, otherwise defaults', () => {
    expect(resolveWorkflowWarningThresholds(WORKFLOW_WARNING_EXAMPLE, {}).warnAfterMinutes).toBe(90)
    expect(review()).toEqual({ warnAfterMinutes: 45, warnCostUsd: 8, warnTokens: 400_000 })
    expect(
      resolveWorkflowWarningThresholds(WORKFLOW_WARNING_EXAMPLE, {
        workflowId: 'review',
        runId: 'run_preview'
      })
    ).toEqual({ warnAfterMinutes: 15, warnCostUsd: 1 })
    expect(() =>
      resolveWorkflowWarningThresholds(WORKFLOW_WARNING_EXAMPLE, { workflowId: 'missing' })
    ).toThrow(/Unknown workflow: missing/)
    expect(() =>
      resolveWorkflowWarningThresholds(WORKFLOW_WARNING_EXAMPLE, { runId: 'missing' })
    ).toThrow(/Unknown run: missing/)
  })

  it('warns at the exact limit and leaves the run running', () => {
    const under = evaluateWorkflowWarnings({
      thresholds: review(),
      observation: parseWorkflowWarningObservation({
        elapsedMs: 45 * 60_000 - 1,
        costUsd: 7.99,
        tokens: 399_999
      }),
      workflowId: 'review'
    })
    expect(under.state).toBe('clear')
    expect(under.stopsRun).toBe(false)
    expect(under.warnings).toEqual([])

    const crossed = evaluateWorkflowWarnings({
      thresholds: review(),
      observation: parseWorkflowWarningObservation({
        startedAtMs: 1_000,
        nowMs: 1_000 + 45 * 60_000,
        costUsd: 8,
        tokens: 400_000
      }),
      workflowId: 'review'
    })
    expect(crossed.state).toBe('warning')
    expect(crossed.stopsRun).toBe(false)
    expect(crossed.warnings.map((warning) => warning.kind)).toEqual(['time', 'cost', 'tokens'])
    expect(formatWorkflowWarningText(crossed, '.orca/workflow-warnings.json')).toContain(
      'The run keeps going. These warnings do not stop it.'
    )
    expect(formatWorkflowWarningText(under)).toContain('No threshold has been crossed.')
  })

  it('treats a missing cost or token count as unknown', () => {
    const view = evaluateWorkflowWarnings({
      thresholds: review(),
      observation: parseWorkflowWarningObservation({ elapsedMs: 60 * 60_000 })
    })
    expect(view.warnings.map((warning) => warning.kind)).toEqual(['time'])
    expect(view.costUsd).toBeNull()
  })

  it('rejects contradictory clocks, negative spend, and preview text that is not a number', () => {
    expect(() =>
      parseWorkflowWarningObservation({ elapsedMs: 1, startedAtMs: 1, nowMs: 2 })
    ).toThrow(/not both/)
    expect(() => parseWorkflowWarningObservation({ startedAtMs: 5, nowMs: 4 })).toThrow(
      /earlier than started-at/
    )
    expect(() => parseWorkflowWarningObservation({ elapsedMs: 1, costUsd: -1 })).toThrow(/cost/)
    expect(() =>
      parsePreviewObservation({ elapsedMinutes: '1.234', costUsd: '', tokens: '' })
    ).toThrow(/2 decimals/)
    const parsed = parsePreviewObservation({ elapsedMinutes: '1.5', costUsd: '', tokens: '10' })
    expect(parsed).toEqual({ elapsedMs: 90_000, costUsd: null, tokens: 10 })
  })

  it('keeps an inset chevron on the settings select in light and dark', () => {
    const css = readFileSync(
      'src/renderer/src/components/settings/orchestration/workflow-warning-select.css',
      'utf8'
    )
    expect(css).toContain('select[data-workflow-warning-select]:not([multiple]):not([size])')
    expect(css).toContain('appearance: none')
    expect(css).toContain('background-position: right 14px center')
    expect(css).toContain('padding-right: 40px')
    expect(css).toContain("stroke='%23404040'")
    expect(css).toContain('.dark select[data-workflow-warning-select]')
    expect(css).toContain("stroke='%23e7e5e4'")
    expect(css).not.toContain('background:')
  })
})
