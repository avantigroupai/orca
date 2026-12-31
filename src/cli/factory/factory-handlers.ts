import type { CommandHandler } from '../dispatch/dispatch'
import { rejectRemoteSelectionFlags } from '../dispatch/remote-selection-flag-rejection'
import { getRequiredStringFlag } from '../arguments/flags'
import { readTextOrFileFlag } from '../arguments/command-body-input'
import { escapeTerminalControlCharacters } from '../../shared/terminal/output/terminal-control-character-escape'
import { checkFactory, initializeFactory } from './factory-files'
import { readFactoryBrief } from './factory-brief'

export const FACTORY_HANDLERS: Record<string, CommandHandler> = {
  'factory init': async ({ cwd, flags, json }) => {
    rejectRemoteSelectionFlags(
      flags,
      'factory files. Run the CLI on the host containing the workspace.'
    )
    const result = await initializeFactory(cwd)
    if (json) {
      console.log(JSON.stringify(result, null, 2))
    } else {
      console.log(
        `Created ${result.created.length} factory files; preserved ${result.preserved.length}.\nRun orca factory check, then orca factory brief feature --spec "Describe the change".`
      )
    }
  },
  'factory check': async ({ cwd, flags, json }) => {
    rejectRemoteSelectionFlags(
      flags,
      'factory files. Run the CLI on the host containing the workspace.'
    )
    const recipes = await checkFactory(cwd)
    const result = recipes.map((recipe) => ({
      id: recipe.workflowId,
      name: recipe.workflow.name,
      steps: recipe.workflow.steps.length,
      roles: Object.keys(recipe.roles)
    }))
    if (json) {
      console.log(JSON.stringify({ workflows: result }, null, 2))
    } else {
      console.log(
        escapeTerminalControlCharacters(
          result
            .map(
              (recipe) =>
                `${recipe.id}: ${recipe.name} (${recipe.steps} steps; roles: ${recipe.roles.join(', ')})`
            )
            .join('\n')
        )
      )
    }
  },
  'factory brief': async ({ cwd, flags, json }) => {
    rejectRemoteSelectionFlags(
      flags,
      'factory files. Run the CLI on the host containing the workspace.'
    )
    const spec = await readTextOrFileFlag(flags, cwd, 'spec', true)
    const brief = await readFactoryBrief(cwd, getRequiredStringFlag(flags, 'workflow'), spec ?? '')
    if (json) {
      console.log(JSON.stringify({ brief }, null, 2))
    } else {
      console.log(escapeTerminalControlCharacters(brief))
    }
  }
}
