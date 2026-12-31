import { useId, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import {
  WORKFLOW_WARNING_EXAMPLE,
  WorkflowWarningError,
  evaluateWorkflowWarnings,
  parsePreviewObservation,
  resolveWorkflowWarningThresholds
} from '../../../../../shared/orchestration/warnings/workflow-warning-thresholds'
import type { WorkflowWarningView } from '../../../../../shared/orchestration/warnings/workflow-warning-thresholds'
import { WorkflowWarningStatus } from './WorkflowWarningStatus'
import './workflow-warning-select.css'

export type WorkflowWarningScope = 'defaults' | 'workflow' | 'run'

type WorkflowWarningPanelProps = {
  initialScope?: WorkflowWarningScope
  initialElapsedMinutes?: string
  initialCostUsd?: string
  initialTokens?: string
}

export function WorkflowWarningPanel({
  initialScope = 'defaults',
  initialElapsedMinutes = '10',
  initialCostUsd = '1.00',
  initialTokens = '1000'
}: WorkflowWarningPanelProps): React.JSX.Element {
  const t = useTranslate()
  const baseId = useId()
  const [scope, setScope] = useState<WorkflowWarningScope>(initialScope)
  const [elapsedMinutes, setElapsedMinutes] = useState(initialElapsedMinutes)
  const [costUsd, setCostUsd] = useState(initialCostUsd)
  const [tokens, setTokens] = useState(initialTokens)
  const preview = previewView(scope, elapsedMinutes, costUsd, tokens)
  return (
    <div className="@container/warnings min-w-0 space-y-4">
      <p className="min-w-0 text-xs text-muted-foreground wrap-anywhere">
        {t(
          'settings.orchestration.workflowWarnings.previewNote',
          'This previews the evaluator. orca warnings status reads .orca/workflow-warnings.json in the workspace. A blank cost or token field means that number is unknown.'
        )}
      </p>
      <div className="min-w-0 space-y-2">
        <label htmlFor={`${baseId}-scope`} className="block text-sm font-medium">
          {t('settings.orchestration.workflowWarnings.scope', 'Which limits to preview')}
        </label>
        <select
          id={`${baseId}-scope`}
          data-workflow-warning-select=""
          className="h-11 w-full min-w-0 appearance-none rounded-md border border-input text-sm text-foreground"
          value={scope}
          onChange={(event) => {
            const next = event.target.value
            if (next === 'defaults' || next === 'workflow' || next === 'run') {
              setScope(next)
            }
          }}
        >
          <option value="defaults">
            {t('settings.orchestration.workflowWarnings.scopeDefaults', 'Defaults')}
          </option>
          <option value="workflow">
            {t('settings.orchestration.workflowWarnings.scopeWorkflow', 'Workflow review')}
          </option>
          <option value="run">
            {t('settings.orchestration.workflowWarnings.scopeRun', 'Run run_preview')}
          </option>
        </select>
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-3 @min-[560px]/warnings:grid-cols-3">
        <Field
          id={`${baseId}-minutes`}
          label={t('settings.orchestration.workflowWarnings.elapsed', 'Elapsed minutes')}
          value={elapsedMinutes}
          onChange={setElapsedMinutes}
        />
        <Field
          id={`${baseId}-cost`}
          label={t('settings.orchestration.workflowWarnings.cost', 'Cost USD')}
          value={costUsd}
          onChange={setCostUsd}
        />
        <Field
          id={`${baseId}-tokens`}
          label={t('settings.orchestration.workflowWarnings.tokens', 'Tokens')}
          value={tokens}
          onChange={setTokens}
        />
      </div>
      {preview.ok ? (
        <WorkflowWarningStatus view={preview.view} />
      ) : (
        <p role="alert" className="min-w-0 text-sm wrap-anywhere">
          {preview.message}
        </p>
      )}
    </div>
  )
}

function Field({
  id,
  label,
  value,
  onChange
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
}): React.JSX.Element {
  return (
    <div className="min-w-0 space-y-2">
      <label htmlFor={id} className="block text-sm font-medium wrap-anywhere">
        {label}
      </label>
      <input
        id={id}
        value={value}
        inputMode="decimal"
        className="h-11 w-full min-w-0 rounded-md border border-input bg-transparent px-3 text-sm text-foreground"
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  )
}

function previewView(
  scope: WorkflowWarningScope,
  elapsedMinutes: string,
  costUsd: string,
  tokens: string
): { ok: true; view: WorkflowWarningView } | { ok: false; message: string } {
  try {
    const selector =
      scope === 'workflow'
        ? { workflowId: 'review' }
        : scope === 'run'
          ? { workflowId: 'review', runId: 'run_preview' }
          : {}
    const thresholds = resolveWorkflowWarningThresholds(WORKFLOW_WARNING_EXAMPLE, selector)
    const observation = parsePreviewObservation({ elapsedMinutes, costUsd, tokens })
    return {
      ok: true,
      view: evaluateWorkflowWarnings({
        thresholds,
        observation,
        ...(selector.workflowId && scope !== 'defaults' ? { workflowId: selector.workflowId } : {}),
        ...(scope === 'run' ? { runId: 'run_preview' } : {})
      })
    }
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof WorkflowWarningError ? error.message : 'The preview numbers are not valid.'
    }
  }
}
