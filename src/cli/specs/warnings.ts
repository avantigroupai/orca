import type { CommandSpec } from '../discovery/command-spec'
import { LOCAL_COMMAND_FLAGS } from '../arguments/args'

const notes = [
  'Reads .orca/workflow-warnings.json in the current directory, including folder workspaces without Git. Run on the workspace host for SSH or remote projects.',
  'A named run uses that run block alone. Otherwise a named workflow uses that workflow block alone. Otherwise defaults apply. Omitted fields are not inherited.',
  'status compares the numbers you pass with those limits and prints a warning. It does not stop, cancel, or fail the run. Exit 0 means the file and numbers were valid, whether or not a limit was crossed. A missing cost or token count is unknown, not zero.',
  'Elapsed time is --elapsed-ms, or both --started-at and --now as epoch milliseconds. A new start time begins a new window. This command does not read provider invoices.'
]

export const WARNING_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['warnings', 'init'],
    summary: 'Create a workflow time and cost warning file without overwriting it',
    usage: 'orca warnings init [--json]',
    allowedFlags: [...LOCAL_COMMAND_FLAGS],
    notes
  },
  {
    path: ['warnings', 'check'],
    summary: 'Validate declarative workflow time and cost warning thresholds',
    usage: 'orca warnings check [--file <path>] [--json]',
    allowedFlags: [...LOCAL_COMMAND_FLAGS, 'file'],
    notes
  },
  {
    path: ['warnings', 'status'],
    summary: 'Report whether a workflow run has crossed a time, cost, or token warning',
    usage:
      'orca warnings status [--file <path>] [--workflow <id>] [--run <id>] (--elapsed-ms <ms> | --started-at <ms> --now <ms>) [--cost-usd <amount>] [--tokens <n>] [--json]',
    allowedFlags: [
      ...LOCAL_COMMAND_FLAGS,
      'file',
      'workflow',
      'run',
      'elapsed-ms',
      'started-at',
      'now',
      'cost-usd',
      'tokens'
    ],
    notes,
    examples: [
      'orca warnings status --workflow review --elapsed-ms 3000000 --cost-usd 9.10 --tokens 410000'
    ]
  }
]
