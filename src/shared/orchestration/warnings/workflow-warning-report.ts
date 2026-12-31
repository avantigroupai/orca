import type {
  WorkflowWarning,
  WorkflowWarningObservation,
  WorkflowWarningThresholds,
  WorkflowWarningView
} from './workflow-warning-thresholds'

export function evaluateWorkflowWarnings(input: {
  thresholds: WorkflowWarningThresholds
  observation: WorkflowWarningObservation
  workflowId?: string
  runId?: string
}): WorkflowWarningView {
  const warnings: WorkflowWarning[] = []
  const { thresholds, observation } = input
  if (thresholds.warnAfterMinutes !== undefined) {
    const limitMs = thresholds.warnAfterMinutes * 60_000
    if (observation.elapsedMs >= limitMs) {
      warnings.push({
        kind: 'time',
        threshold: thresholds.warnAfterMinutes,
        observed: observation.elapsedMs / 60_000,
        message: `Time crossed ${formatMinutes(thresholds.warnAfterMinutes)} (${formatMinutesFromMs(observation.elapsedMs)} elapsed).`
      })
    }
  }
  if (thresholds.warnCostUsd !== undefined && observation.costUsd !== null) {
    if (Math.round(observation.costUsd * 100) >= Math.round(thresholds.warnCostUsd * 100)) {
      warnings.push({
        kind: 'cost',
        threshold: thresholds.warnCostUsd,
        observed: observation.costUsd,
        message: `Cost crossed ${formatWarningUsd(thresholds.warnCostUsd)} (${formatWarningUsd(observation.costUsd)} spent).`
      })
    }
  }
  if (thresholds.warnTokens !== undefined && observation.tokens !== null) {
    if (observation.tokens >= thresholds.warnTokens) {
      warnings.push({
        kind: 'tokens',
        threshold: thresholds.warnTokens,
        observed: observation.tokens,
        message: `Tokens crossed ${thresholds.warnTokens} (${observation.tokens} tokens).`
      })
    }
  }
  return {
    state: warnings.length > 0 ? 'warning' : 'clear',
    stopsRun: false,
    workflowId: input.workflowId ?? null,
    runId: input.runId ?? null,
    thresholds,
    elapsedMs: observation.elapsedMs,
    costUsd: observation.costUsd,
    tokens: observation.tokens,
    warnings
  }
}

export function formatWarningUsd(value: number): string {
  const cents = Math.round(value * 100)
  const sign = cents < 0 ? '-' : ''
  const absolute = Math.abs(cents)
  return `${sign}$${Math.trunc(absolute / 100)}.${String(absolute % 100).padStart(2, '0')}`
}

export function formatThresholdSummary(thresholds: WorkflowWarningThresholds): string {
  const parts: string[] = []
  if (thresholds.warnAfterMinutes !== undefined) {
    parts.push(formatMinutes(thresholds.warnAfterMinutes))
  }
  if (thresholds.warnCostUsd !== undefined) {
    parts.push(formatWarningUsd(thresholds.warnCostUsd))
  }
  if (thresholds.warnTokens !== undefined) {
    parts.push(`${thresholds.warnTokens} tokens`)
  }
  return parts.join(', ')
}

export function formatWorkflowWarningText(view: WorkflowWarningView, file?: string): string {
  const lines = [
    `Workflow warnings: ${view.state}`,
    ...(file ? [`File: ${file}`] : []),
    `Workflow: ${view.workflowId ?? 'defaults'}`,
    `Run: ${view.runId ?? 'none'}`,
    `Limits: ${formatThresholdSummary(view.thresholds)}`,
    'The run keeps going. These warnings do not stop it.',
    ...(view.warnings.length > 0
      ? view.warnings.map((warning) => `- ${warning.message}`)
      : ['No threshold has been crossed.'])
  ]
  return lines.join('\n')
}

function formatMinutes(minutes: number): string {
  return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`
}

function formatMinutesFromMs(elapsedMs: number): string {
  const tenths = Math.round(elapsedMs / 6_000)
  const whole = Math.trunc(tenths / 10)
  const fraction = Math.abs(tenths % 10)
  const text = fraction === 0 ? String(whole) : `${whole}.${fraction}`
  return `${text} ${text === '1' ? 'minute' : 'minutes'}`
}
