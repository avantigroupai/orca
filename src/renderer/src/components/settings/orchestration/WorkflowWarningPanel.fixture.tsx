import { defineFixture } from '../../../component-fixtures/component-fixture'
import { WorkflowWarningPanel } from './WorkflowWarningPanel'

const warning = {
  initialScope: 'workflow' as const,
  initialElapsedMinutes: '50',
  initialCostUsd: '9.10',
  initialTokens: '410000'
}

export const desktopWarning = defineFixture({
  width: 720,
  render: () => <WorkflowWarningPanel {...warning} />
})

export const mobileWarning = defineFixture({
  width: 375,
  render: () => <WorkflowWarningPanel {...warning} />
})

export const desktopClear = defineFixture({
  width: 720,
  render: () => <WorkflowWarningPanel />
})

export const mobileClear = defineFixture({
  width: 375,
  render: () => <WorkflowWarningPanel />
})
