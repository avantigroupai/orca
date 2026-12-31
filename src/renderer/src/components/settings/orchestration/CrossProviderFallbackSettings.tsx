import { ChevronDown, ChevronUp, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import {
  CROSS_PROVIDER_FALLBACK_PROVIDERS,
  providerDisplayName,
  type CrossProviderFailoverEvent,
  type CrossProviderFallbackProvider
} from '../../../../../shared/orchestration/cross-provider-fallback/cross-provider-fallback'
import {
  getCrossProviderFallbackDescription,
  getCrossProviderFallbackTitle
} from './cross-provider-fallback-copy'

const IDLE_FAILOVER_STATUS: CrossProviderFallbackStatus = { kind: 'idle' }

const SELECT_CHEVRON =
  "url('data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 viewBox=%220 0 16 16%22 fill=%22none%22 stroke=%22%238a8f98%22 stroke-width=%221.8%22 stroke-linecap=%22round%22 stroke-linejoin=%22round%22%3E%3Cpath d=%22M4 6l4 4 4-4%22/%3E%3C/svg%3E')"

export type CrossProviderFallbackStatus =
  | { kind: 'idle' }
  | { kind: 'failover'; event: CrossProviderFailoverEvent }
  | { kind: 'exhausted'; message: string }

type CrossProviderFallbackSettingsProps = {
  chain: readonly CrossProviderFallbackProvider[]
  disabled?: boolean
  status?: CrossProviderFallbackStatus
  onChange: (chain: CrossProviderFallbackProvider[]) => void
}

export function CrossProviderFallbackSettings({
  chain,
  disabled = false,
  status = IDLE_FAILOVER_STATUS,
  onChange
}: CrossProviderFallbackSettingsProps): React.JSX.Element {
  const t = useTranslate()
  const remaining = CROSS_PROVIDER_FALLBACK_PROVIDERS.filter(
    (provider) => !chain.includes(provider)
  )
  const move = (index: number, direction: -1 | 1) => {
    const next = chain.slice()
    const target = index + direction
    const current = next[index]
    const swap = next[target]
    if (current === undefined || swap === undefined) {
      return
    }
    next[index] = swap
    next[target] = current
    onChange(next)
  }
  return (
    <section
      className="min-w-0 max-w-full space-y-4 py-4"
      aria-labelledby="cross-provider-fallback-title"
    >
      <div className="min-w-0 space-y-1">
        <h3 id="cross-provider-fallback-title" className="text-sm font-medium">
          {getCrossProviderFallbackTitle(t)}
        </h3>
        <p className="max-w-full text-xs leading-5 text-muted-foreground">
          {getCrossProviderFallbackDescription(t)}
        </p>
      </div>
      <ol className="m-0 grid min-w-0 list-none gap-2 p-0">
        {chain.length === 0 ? (
          <li className="rounded-md border border-border px-4 py-3 text-xs text-muted-foreground">
            {t(
              'auto.components.settings.OrchestrationPane.crossProviderFallbackEmpty',
              'No providers yet. Add at least two. Orca leaves the requested provider in place until then.'
            )}
          </li>
        ) : (
          chain.map((provider, index) => (
            <li
              key={provider}
              className="flex min-w-0 flex-wrap items-center gap-3 rounded-md border border-border px-3 py-2"
            >
              <span className="w-6 shrink-0 text-xs tabular-nums text-muted-foreground">
                {index + 1}
              </span>
              <span className="min-w-0 grow text-sm">{providerDisplayName(provider)}</span>
              <div className="flex shrink-0 gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  disabled={disabled || index === 0}
                  aria-label={t(
                    'auto.components.settings.OrchestrationPane.crossProviderFallbackMoveUp',
                    'Move {{name}} earlier',
                    { name: providerDisplayName(provider) }
                  )}
                  onClick={() => move(index, -1)}
                >
                  <ChevronUp />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  disabled={disabled || index === chain.length - 1}
                  aria-label={t(
                    'auto.components.settings.OrchestrationPane.crossProviderFallbackMoveDown',
                    'Move {{name}} later',
                    { name: providerDisplayName(provider) }
                  )}
                  onClick={() => move(index, 1)}
                >
                  <ChevronDown />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  disabled={disabled}
                  aria-label={t(
                    'auto.components.settings.OrchestrationPane.crossProviderFallbackRemove',
                    'Remove {{name}}',
                    { name: providerDisplayName(provider) }
                  )}
                  onClick={() => onChange(chain.filter((entry) => entry !== provider))}
                >
                  <X />
                </Button>
              </div>
            </li>
          ))
        )}
      </ol>
      <form
        className="flex min-w-0 flex-wrap items-center gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          const provider = data.get('provider')
          if (
            typeof provider !== 'string' ||
            !remaining.includes(provider as CrossProviderFallbackProvider)
          ) {
            return
          }
          onChange([...chain, provider as CrossProviderFallbackProvider])
          event.currentTarget.reset()
        }}
      >
        <label
          className="relative min-w-0 grow text-xs text-muted-foreground"
          htmlFor="cross-provider-fallback-add"
        >
          {t(
            'auto.components.settings.OrchestrationPane.crossProviderFallbackAddLabel',
            'Add a provider'
          )}
          <select
            id="cross-provider-fallback-add"
            name="provider"
            disabled={disabled || remaining.length === 0}
            defaultValue={remaining[0] ?? ''}
            className="mt-1 block h-10 w-full min-w-0 max-w-full rounded-md border border-border bg-background bg-no-repeat text-sm text-foreground"
            style={{
              appearance: 'none',
              WebkitAppearance: 'none',
              backgroundColor: 'transparent',
              backgroundImage: SELECT_CHEVRON,
              backgroundRepeat: 'no-repeat',
              backgroundPosition: 'right 14px center',
              backgroundSize: '12px 12px',
              padding: '0 40px 0 12px'
            }}
          >
            {remaining.length === 0 ? (
              <option value="">
                {t(
                  'auto.components.settings.OrchestrationPane.crossProviderFallbackAllAdded',
                  'All providers are in the chain'
                )}
              </option>
            ) : (
              remaining.map((provider) => (
                <option key={provider} value={provider}>
                  {providerDisplayName(provider)}
                </option>
              ))
            )}
          </select>
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            className="pointer-events-none absolute right-3.5 bottom-3 size-3 text-muted-foreground"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4 6l4 4 4-4" />
          </svg>
        </label>
        <Button type="submit" variant="outline" disabled={disabled || remaining.length === 0}>
          {t('auto.components.settings.OrchestrationPane.crossProviderFallbackAdd', 'Add')}
        </Button>
      </form>
      <CrossProviderFailoverStatus status={status} chain={chain} />
    </section>
  )
}

export function CrossProviderFailoverStatus({
  status,
  chain
}: {
  status: CrossProviderFallbackStatus
  chain: readonly CrossProviderFallbackProvider[]
}): React.JSX.Element {
  const t = useTranslate()
  const order = chain.map((provider) => providerDisplayName(provider)).join(' → ')
  const message =
    status.kind === 'failover'
      ? status.event.message
      : status.kind === 'exhausted'
        ? status.message
        : chain.length < 2
          ? t(
              'auto.components.settings.OrchestrationPane.crossProviderFallbackIdleShort',
              'Fallback stays off until the chain has two providers.'
            )
          : t(
              'auto.components.settings.OrchestrationPane.crossProviderFallbackIdleOrder',
              'No failover yet. Order: {{order}}',
              { order }
            )
  const detail =
    status.kind === 'failover'
      ? t(
          'auto.components.settings.OrchestrationPane.crossProviderFallbackAttempt',
          '{{reason}} · attempt {{attempt}} of {{max}}',
          {
            reason: status.event.reason,
            attempt: String(status.event.attempt),
            max: String(status.event.maxAttempts)
          }
        )
      : null
  return (
    <div role="status" className="min-w-0 rounded-md border border-border px-4 py-3">
      <p className="text-xs font-medium">
        {t(
          'auto.components.settings.OrchestrationPane.crossProviderFallbackStatus',
          'Failover status'
        )}
      </p>
      <p className="mt-1 max-w-full text-sm leading-5 wrap-break-word">{message}</p>
      {detail ? (
        <p className="mt-1 text-xs text-muted-foreground wrap-break-word">{detail}</p>
      ) : null}
    </div>
  )
}
