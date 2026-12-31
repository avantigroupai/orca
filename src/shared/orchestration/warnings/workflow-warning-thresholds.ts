import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

/** Same shape as repository workflow ids: lowercase, no Windows device names. */
export const WORKFLOW_WARNING_ID =
  /^(?!(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$)[a-z][a-z0-9-]{0,63}$/
const RUN_ID = /^(?!(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$)[a-z][a-z0-9_-]{0,80}$/
const MAX_NAMED = 50
const MAX_MINUTES = 10_080
const MAX_USD = 100_000
const MAX_TOKENS = 2_000_000_000
const MAX_ELAPSED_MS = 366 * 24 * 60 * 60 * 1000
const MAX_OBSERVED_USD = 1_000_000_000
const MAX_OBSERVED_TOKENS = 10_000_000_000

export class WorkflowWarningError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'WorkflowWarningError'
  }
}

export type WorkflowWarningThresholds = {
  warnAfterMinutes?: number
  warnCostUsd?: number
  warnTokens?: number
}

export type WorkflowWarningDocument = {
  version: 1
  defaults?: WorkflowWarningThresholds
  workflows?: Record<string, WorkflowWarningThresholds>
  runs?: Record<string, WorkflowWarningThresholds>
}

export type WorkflowWarningKind = 'time' | 'cost' | 'tokens'

export type WorkflowWarning = {
  kind: WorkflowWarningKind
  threshold: number
  observed: number
  message: string
}

export type WorkflowWarningObservation = {
  elapsedMs: number
  costUsd: number | null
  tokens: number | null
}

export type WorkflowWarningView = {
  state: 'clear' | 'warning'
  stopsRun: false
  workflowId: string | null
  runId: string | null
  thresholds: WorkflowWarningThresholds
  elapsedMs: number
  costUsd: number | null
  tokens: number | null
  warnings: WorkflowWarning[]
}

const wholeNumber = (field: string, max: number) =>
  z.custom<number>(
    (value) =>
      typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= max,
    { message: `${field} must be a whole number from 1 to ${max}.` }
  )

const usdAmount = (field: string, max: number) =>
  z.custom<number>(
    (value) =>
      typeof value === 'number' &&
      Number.isFinite(value) &&
      value > 0 &&
      value <= max &&
      Math.abs(value * 100 - Math.round(value * 100)) < 1e-6,
    { message: `${field} must be a positive USD amount with at most 2 decimals, up to ${max}.` }
  )

function thresholdSchema() {
  return z
    .object({
      warnAfterMinutes: wholeNumber('warnAfterMinutes', MAX_MINUTES).optional(),
      warnCostUsd: usdAmount('warnCostUsd', MAX_USD).optional(),
      warnTokens: wholeNumber('warnTokens', MAX_TOKENS).optional()
    })
    .strict()
    .superRefine((value, ctx) => {
      if (
        value.warnAfterMinutes === undefined &&
        value.warnCostUsd === undefined &&
        value.warnTokens === undefined
      ) {
        ctx.addIssue({
          code: 'custom',
          message: 'Declare warnAfterMinutes, warnCostUsd, or warnTokens.'
        })
      }
    })
}

export const workflowWarningDocumentSchema = lazyZodSchema(() =>
  z
    .object({
      version: z.literal(1),
      defaults: thresholdSchema().optional(),
      workflows: z.record(z.string().regex(WORKFLOW_WARNING_ID), thresholdSchema()).optional(),
      runs: z.record(z.string().regex(RUN_ID), thresholdSchema()).optional()
    })
    .strict()
    .superRefine((document, ctx) => {
      const workflows = Object.keys(document.workflows ?? {})
      const runs = Object.keys(document.runs ?? {})
      if (workflows.length > MAX_NAMED) {
        ctx.addIssue({ code: 'custom', message: 'A file may declare at most 50 workflows.' })
      }
      if (runs.length > MAX_NAMED) {
        ctx.addIssue({ code: 'custom', message: 'A file may declare at most 50 runs.' })
      }
      if (!document.defaults && workflows.length === 0 && runs.length === 0) {
        ctx.addIssue({
          code: 'custom',
          message: 'Declare defaults, a workflow, or a run.'
        })
      }
    })
)

export const WORKFLOW_WARNING_EXAMPLE: WorkflowWarningDocument = {
  version: 1,
  defaults: { warnAfterMinutes: 90 },
  workflows: {
    review: { warnAfterMinutes: 45, warnCostUsd: 8, warnTokens: 400_000 }
  },
  runs: {
    run_preview: { warnAfterMinutes: 15, warnCostUsd: 1 }
  }
}

export function parseWorkflowWarningDocument(value: unknown): WorkflowWarningDocument {
  const parsed = workflowWarningDocumentSchema.safeParse(value)
  if (!parsed.success) {
    throw new WorkflowWarningError(parsed.error.issues.map(issueLine).join('\n'))
  }
  return parsed.data
}

function issueLine(issue: { path: PropertyKey[]; message: string }): string {
  const path = issue.path.map(String).join('.')
  return path ? `${path}: ${issue.message}` : issue.message
}

export function resolveWorkflowWarningThresholds(
  document: WorkflowWarningDocument,
  selector: { workflowId?: string; runId?: string }
): WorkflowWarningThresholds {
  const workflowId = selector.workflowId
  const runId = selector.runId
  if (workflowId && !document.workflows?.[workflowId]) {
    throw new WorkflowWarningError(`Unknown workflow: ${workflowId}.`)
  }
  if (runId && !document.runs?.[runId]) {
    throw new WorkflowWarningError(`Unknown run: ${runId}.`)
  }
  // A named run or workflow replaces the broader block. Omitted fields are not inherited.
  const thresholds = runId
    ? document.runs?.[runId]
    : workflowId
      ? document.workflows?.[workflowId]
      : document.defaults
  if (!thresholds) {
    throw new WorkflowWarningError(
      'No warning thresholds apply. Declare defaults, or pass --workflow or --run.'
    )
  }
  return thresholds
}

export function parseWorkflowWarningObservation(input: {
  elapsedMs?: number
  startedAtMs?: number
  nowMs?: number
  costUsd?: number | null
  tokens?: number | null
}): WorkflowWarningObservation {
  const hasElapsed = input.elapsedMs !== undefined
  const hasClock = input.startedAtMs !== undefined || input.nowMs !== undefined
  if (hasElapsed && hasClock) {
    throw new WorkflowWarningError('Pass elapsed time or a start and now, not both.')
  }
  if (!hasElapsed && (input.startedAtMs === undefined || input.nowMs === undefined)) {
    throw new WorkflowWarningError('Pass elapsed time, or both a start time and now.')
  }
  const elapsedMs = hasElapsed
    ? requireWhole('elapsed time', input.elapsedMs ?? 0, MAX_ELAPSED_MS, true)
    : requireClock(input.startedAtMs ?? 0, input.nowMs ?? 0)
  return {
    elapsedMs,
    costUsd: parseOptionalAmount(input.costUsd),
    tokens: parseOptionalTokens(input.tokens)
  }
}

function requireClock(startedAtMs: number, nowMs: number): number {
  requireWhole('started-at', startedAtMs, Number.MAX_SAFE_INTEGER, true)
  requireWhole('now', nowMs, Number.MAX_SAFE_INTEGER, true)
  if (nowMs < startedAtMs) {
    throw new WorkflowWarningError('now is earlier than started-at.')
  }
  return requireWhole('elapsed time', nowMs - startedAtMs, MAX_ELAPSED_MS, true)
}

function requireWhole(field: string, value: number, max: number, allowZero: boolean): number {
  if (!Number.isSafeInteger(value) || value < (allowZero ? 0 : 1) || value > max) {
    throw new WorkflowWarningError(`${field} must be a whole number from 0 to ${max}.`)
  }
  return value
}

function parseOptionalAmount(value: number | null | undefined): number | null {
  if (value === undefined || value === null) {
    return null
  }
  if (!Number.isFinite(value) || value < 0 || value > MAX_OBSERVED_USD) {
    throw new WorkflowWarningError(
      `cost must be a finite USD amount from 0 to ${MAX_OBSERVED_USD}.`
    )
  }
  return value
}

function parseOptionalTokens(value: number | null | undefined): number | null {
  if (value === undefined || value === null) {
    return null
  }
  if (!Number.isSafeInteger(value) || value < 0 || value > MAX_OBSERVED_TOKENS) {
    throw new WorkflowWarningError(
      `tokens must be a whole number from 0 to ${MAX_OBSERVED_TOKENS}.`
    )
  }
  return value
}

export {
  evaluateWorkflowWarnings,
  formatThresholdSummary,
  formatWarningUsd,
  formatWorkflowWarningText
} from './workflow-warning-report'

export function parsePreviewObservation(input: {
  elapsedMinutes: string
  costUsd: string
  tokens: string
}): WorkflowWarningObservation {
  const minutes = input.elapsedMinutes.trim()
  if (!/^\d+(\.\d{1,2})?$/.test(minutes)) {
    throw new WorkflowWarningError('Elapsed minutes must be a number with at most 2 decimals.')
  }
  const elapsedMinutes = Number(minutes)
  if (elapsedMinutes > MAX_MINUTES) {
    throw new WorkflowWarningError(`Elapsed minutes must be from 0 to ${MAX_MINUTES}.`)
  }
  const costText = input.costUsd.trim()
  const tokenText = input.tokens.trim()
  return parseWorkflowWarningObservation({
    elapsedMs: Math.round(elapsedMinutes * 60_000),
    costUsd: costText === '' ? null : parsePreviewUsd(costText),
    tokens: tokenText === '' ? null : parsePreviewTokens(tokenText)
  })
}

function parsePreviewUsd(value: string): number {
  if (!/^\d+(\.\d{1,2})?$/.test(value)) {
    throw new WorkflowWarningError('Cost must be a USD amount with at most 2 decimals, or blank.')
  }
  return Number(value)
}

function parsePreviewTokens(value: string): number {
  if (!/^\d+$/.test(value)) {
    throw new WorkflowWarningError('Tokens must be a whole number, or blank when unknown.')
  }
  return Number(value)
}
