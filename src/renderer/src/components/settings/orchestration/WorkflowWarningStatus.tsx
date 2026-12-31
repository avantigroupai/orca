import type { ReactNode } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { formatThresholdSummary } from '../../../../../shared/orchestration/warnings/workflow-warning-thresholds'
import type { WorkflowWarningView } from '../../../../../shared/orchestration/warnings/workflow-warning-thresholds'

type WorkflowWarningStatusProps = {
  view: WorkflowWarningView
}

export function WorkflowWarningStatus({ view }: WorkflowWarningStatusProps): React.JSX.Element {
  const t = useTranslate()
  const warning = view.state === 'warning'
  return (
    <section
      data-warning-state={view.state}
      className="min-w-0 space-y-3 rounded-lg border border-border p-4"
      aria-label={t('settings.orchestration.workflowWarnings.statusLabel', 'Warning status')}
    >
      <div className="flex min-w-0 items-start gap-3">
        <StatusIcon warning={warning} />
        <div className="min-w-0 space-y-1">
          <h3 className="text-sm font-semibold wrap-anywhere">
            {warning
              ? t('settings.orchestration.workflowWarnings.stateWarning', 'Warning')
              : t('settings.orchestration.workflowWarnings.stateClear', 'Clear')}
          </h3>
          <p className="text-xs text-muted-foreground wrap-anywhere">
            {t(
              'settings.orchestration.workflowWarnings.keepsGoing',
              'The run keeps going. These warnings do not stop it.'
            )}
          </p>
        </div>
      </div>
      <dl className="grid min-w-0 gap-2 text-sm">
        <Detail
          term={t('settings.orchestration.workflowWarnings.workflow', 'Workflow')}
          value={
            view.workflowId ?? t('settings.orchestration.workflowWarnings.defaults', 'Defaults')
          }
        />
        <Detail
          term={t('settings.orchestration.workflowWarnings.run', 'Run')}
          value={view.runId ?? t('settings.orchestration.workflowWarnings.noRun', 'None')}
        />
        <Detail
          term={t('settings.orchestration.workflowWarnings.limits', 'Limits')}
          value={formatThresholdSummary(view.thresholds)}
        />
      </dl>
      {view.warnings.length > 0 ? (
        <ul className="min-w-0 space-y-2 text-sm">
          {view.warnings.map((item) => (
            <li key={item.kind} className="min-w-0 wrap-anywhere">
              {item.message}
            </li>
          ))}
        </ul>
      ) : (
        <p className="min-w-0 text-sm wrap-anywhere">
          {t(
            'settings.orchestration.workflowWarnings.noneCrossed',
            'No threshold has been crossed.'
          )}
        </p>
      )}
    </section>
  )
}

function Detail({ term, value }: { term: string; value: string }): React.JSX.Element {
  return (
    <div className="flex min-w-0 flex-wrap gap-x-3 gap-y-1">
      <dt className="text-muted-foreground">{term}</dt>
      <dd className="min-w-0 font-medium wrap-anywhere">{value}</dd>
    </div>
  )
}

function StatusIcon({ warning }: { warning: boolean }): ReactNode {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="mt-0.5 size-5 shrink-0 stroke-current"
      fill="none"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {warning ? (
        <path d="M12 4.5 20.5 19.5h-17L12 4.5Z M12 10v4 M12 16.5h.01" />
      ) : (
        <circle cx="12" cy="12" r="8" />
      )}
    </svg>
  )
}
