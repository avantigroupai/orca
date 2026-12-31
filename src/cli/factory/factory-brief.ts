import { compileFactoryBrief } from '../../shared/orchestration/factory/workflow-recipe'
import { isWorkerStartTaskSpecTooLarge } from '../../shared/orchestration/workers/orchestration-worker-start-prompt-budget'
import { RuntimeClientError } from '../runtime/connection/types'
import { loadFactoryRecipe } from './factory-files'

export async function readFactoryBrief(
  cwd: string,
  workflowId: string,
  spec: string
): Promise<string> {
  if (!spec.trim()) {
    throw new RuntimeClientError(
      'invalid_argument',
      'A factory workflow needs a nonblank --spec or --spec-file.'
    )
  }
  const recipe = await loadFactoryRecipe(cwd, workflowId)
  const brief = compileFactoryBrief(recipe, spec)
  if (await isWorkerStartTaskSpecTooLarge(brief)) {
    throw new RuntimeClientError(
      'invalid_argument',
      'The compiled factory brief exceeds the worker-start prompt budget. Shorten the task, role pages, or workflow.'
    )
  }
  return brief
}
