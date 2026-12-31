import type { CommandHandler } from '../dispatch/dispatch'
import { rejectRemoteSelectionFlags } from '../dispatch/remote-selection-flag-rejection'
import {
  getOptionalNonNegativeIntegerFlag,
  getOptionalNumberFlag,
  getOptionalStringFlagAllowingEmpty
} from '../arguments/flags'
import { escapeTerminalControlCharacters } from '../../shared/terminal/output/terminal-control-character-escape'
import { RuntimeClientError } from '../runtime/connection/types'
import {
  WorkflowWarningError,
  evaluateWorkflowWarnings,
  formatThresholdSummary,
  formatWorkflowWarningText,
  parseWorkflowWarningObservation,
  resolveWorkflowWarningThresholds
} from '../../shared/orchestration/warnings/workflow-warning-thresholds'
import { displayWarningFile, initializeWarningFile, readWarningDocument } from './warning-files'

function asClientError(error: unknown): never {
  if (error instanceof WorkflowWarningError) {
    throw new RuntimeClientError('invalid_argument', error.message)
  }
  throw error
}

function optionalFile(flags: Map<string, string | boolean>): string | undefined {
  const file = getOptionalStringFlagAllowingEmpty(flags, 'file')
  if (file === undefined) {
    return undefined
  }
  if (file.trim() === '') {
    throw new RuntimeClientError('invalid_argument', 'The warning file path is empty.')
  }
  return file
}

function print(json: boolean, value: unknown, text: string): void {
  if (json) {
    console.log(JSON.stringify(value, null, 2))
    return
  }
  console.log(escapeTerminalControlCharacters(text))
}

export const WARNING_HANDLERS: Record<string, CommandHandler> = {
  'warnings init': async ({ cwd, flags, json }) => {
    rejectRemoteSelectionFlags(
      flags,
      'warning files. Run the CLI on the host containing the workspace.'
    )
    try {
      const result = await initializeWarningFile(cwd)
      const file = displayWarningFile(cwd, result.path)
      print(
        json,
        { file, created: result.created },
        result.created ? `Created ${file}` : `Preserved ${file}`
      )
    } catch (error) {
      asClientError(error)
    }
  },
  'warnings check': async ({ cwd, flags, json }) => {
    rejectRemoteSelectionFlags(
      flags,
      'warning files. Run the CLI on the host containing the workspace.'
    )
    try {
      const loaded = await readWarningDocument(cwd, optionalFile(flags))
      const file = displayWarningFile(cwd, loaded.path)
      const workflows = Object.entries(loaded.document.workflows ?? {}).map(([id, thresholds]) => ({
        id,
        limits: formatThresholdSummary(thresholds)
      }))
      const runs = Object.entries(loaded.document.runs ?? {}).map(([id, thresholds]) => ({
        id,
        limits: formatThresholdSummary(thresholds)
      }))
      print(
        json,
        {
          file,
          defaults: loaded.document.defaults
            ? formatThresholdSummary(loaded.document.defaults)
            : null,
          workflows,
          runs
        },
        [
          `File: ${file}`,
          `defaults: ${loaded.document.defaults ? formatThresholdSummary(loaded.document.defaults) : 'none'}`,
          ...workflows.map((entry) => `workflow ${entry.id}: ${entry.limits}`),
          ...runs.map((entry) => `run ${entry.id}: ${entry.limits}`)
        ].join('\n')
      )
    } catch (error) {
      asClientError(error)
    }
  },
  'warnings status': async ({ cwd, flags, json }) => {
    rejectRemoteSelectionFlags(
      flags,
      'warning files. Run the CLI on the host containing the workspace.'
    )
    try {
      const report = await buildWarningStatus(cwd, flags)
      print(json, report.value, report.text)
    } catch (error) {
      asClientError(error)
    }
  }
}

export async function buildWarningStatus(
  cwd: string,
  flags: Map<string, string | boolean>
): Promise<{ value: unknown; text: string }> {
  const loaded = await readWarningDocument(cwd, optionalFile(flags))
  const workflowId = blankToUndefined(getOptionalStringFlagAllowingEmpty(flags, 'workflow'))
  const runId = blankToUndefined(getOptionalStringFlagAllowingEmpty(flags, 'run'))
  const thresholds = resolveWorkflowWarningThresholds(loaded.document, {
    ...(workflowId ? { workflowId } : {}),
    ...(runId ? { runId } : {})
  })
  const observation = parseWorkflowWarningObservation({
    elapsedMs: getOptionalNonNegativeIntegerFlag(flags, 'elapsed-ms'),
    startedAtMs: getOptionalNonNegativeIntegerFlag(flags, 'started-at'),
    nowMs: getOptionalNonNegativeIntegerFlag(flags, 'now'),
    costUsd: flags.has('cost-usd') ? requiredCost(flags) : null,
    tokens: getOptionalNonNegativeIntegerFlag(flags, 'tokens') ?? null
  })
  const view = evaluateWorkflowWarnings({
    thresholds,
    observation,
    ...(workflowId ? { workflowId } : {}),
    ...(runId ? { runId } : {})
  })
  const file = displayWarningFile(cwd, loaded.path)
  return { value: { ...view, file }, text: formatWorkflowWarningText(view, file) }
}

function blankToUndefined(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined
  }
  if (value.trim() === '') {
    throw new RuntimeClientError('invalid_argument', 'The id is empty.')
  }
  return value
}

function requiredCost(flags: Map<string, string | boolean>): number {
  const cost = getOptionalNumberFlag(flags, 'cost-usd')
  if (cost === undefined) {
    throw new RuntimeClientError('invalid_argument', 'Invalid numeric value for --cost-usd')
  }
  return cost
}
