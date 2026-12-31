import type { CommandSpec } from '../discovery/command-spec'
import { LOCAL_COMMAND_FLAGS } from '../arguments/args'

const notes = [
  'Reads .orca/factory in the current directory on this machine, including folder workspaces without Git. Run on the workspace host for SSH or remote projects.',
  'Recipes compile into coordinator instructions for existing Orca orchestration. Conditions and person gates are agent-coordinated, not runtime-enforced tool policies.'
]

export const FACTORY_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['factory', 'init'],
    summary: 'Create repository roles and a review workflow without overwriting existing files',
    usage: 'orca factory init [--json]',
    allowedFlags: [...LOCAL_COMMAND_FLAGS],
    notes
  },
  {
    path: ['factory', 'check'],
    summary: 'Validate repository workflow graphs and their role pages',
    usage: 'orca factory check [--json]',
    allowedFlags: [...LOCAL_COMMAND_FLAGS],
    notes
  },
  {
    path: ['factory', 'brief'],
    summary: 'Compile a repository workflow and task into a coordinator brief',
    usage: 'orca factory brief <workflow> (--spec <text> | --spec-file <path|->) [--json]',
    allowedFlags: [...LOCAL_COMMAND_FLAGS, 'workflow', 'spec', 'spec-file'],
    positionalArgs: ['workflow'],
    notes,
    examples: ['orca factory brief feature --spec "Add an export command"']
  }
]
