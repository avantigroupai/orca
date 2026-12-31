import { isWorkerStartTaskSpecTooLarge } from '../../shared/orchestration/workers/orchestration-worker-start-prompt-budget'
import { RuntimeClientError } from '../runtime/connection/types'

export async function assertFactoryBriefBudget(brief: string): Promise<void> {
  if (await isWorkerStartTaskSpecTooLarge(brief)) {
    throw new RuntimeClientError(
      'invalid_argument',
      'The compiled factory brief exceeds the worker-start prompt budget. Shorten the task, role pages, or workflow.'
    )
  }
}
