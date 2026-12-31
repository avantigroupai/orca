import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import { searchKeywords } from '../search/settings-search-keywords'

export function getCrossProviderFallbackTitle(t: Translate = translate): string {
  return t(
    'auto.components.settings.OrchestrationPane.crossProviderFallbackTitle',
    'Cross-provider fallback'
  )
}

export function getCrossProviderFallbackDescription(t: Translate = translate): string {
  return t(
    'auto.components.settings.OrchestrationPane.crossProviderFallbackDescription',
    'When a provider hits a quota, weekly limit, or rate limit, Orca continues the same task on the next provider in this order.'
  )
}

export function getCrossProviderFallbackSearchKeywords(): string[] {
  return searchKeywords([
    { key: 'auto.components.settings.orchestration.search.32c5098e7b', fallback: 'claude' },
    { key: 'auto.components.settings.orchestration.search.f278fd04db', fallback: 'codex' },
    { key: 'auto.components.settings.orchestration.search.741dfc03fa', fallback: 'worker' },
    { key: 'auto.components.settings.orchestration.search.eee028ae14', fallback: 'dispatch' }
  ])
}
