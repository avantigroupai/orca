import { compileFactoryBrief } from '../../shared/orchestration/factory/workflow-recipe'
import { RuntimeClientError } from '../runtime/connection/types'
import { loadFactoryRecipe } from './factory-files'
import { assertFactoryBriefBudget } from './factory-prompt-budget'

export async function readFactoryBrief(
  cwd: string,
  workflowId: string,
  spec: string
): Promise<string> {
  return (await loadFactoryBrief(cwd, workflowId, spec)).brief
}

export async function loadFactoryBrief(
  cwd: string,
  workflowId: string,
  spec: string
): Promise<{ brief: string; sourcePath: string }> {
  if (!spec.trim()) {
    throw new RuntimeClientError(
      'invalid_argument',
      'A factory workflow needs a nonblank --spec or --spec-file.'
    )
  }
  const recipe = await loadFactoryRecipe(cwd, workflowId)
  const brief = compileFactoryBrief(recipe, spec)
  await assertFactoryBriefBudget(brief)
  return { brief, sourcePath: recipe.sourcePath }
}
