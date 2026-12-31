import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import { searchKeywords } from '../search/settings-search-keywords'

export function getWorkflowWarningTitle(t: Translate = translate): string {
  return t('settings.orchestration.workflowWarnings.title', 'Workflow time and cost warnings')
}

export function getWorkflowWarningDescription(t: Translate = translate): string {
  return t(
    'settings.orchestration.workflowWarnings.description',
    'Warn when a declared workflow or run crosses a time, cost, or token limit. The warning does not stop the run.'
  )
}

export function getWorkflowWarningSearchKeywords(): string[] {
  return searchKeywords([
    {
      key: 'settings.orchestration.workflowWarnings.keyword.minutes',
      fallback: 'minutes'
    },
    { key: 'settings.orchestration.workflowWarnings.keyword.budget', fallback: 'budget' },
    { key: 'settings.orchestration.workflowWarnings.keyword.cost', fallback: 'cost' },
    { key: 'settings.orchestration.workflowWarnings.keyword.tokens', fallback: 'tokens' }
  ])
}
