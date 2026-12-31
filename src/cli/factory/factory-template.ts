import type { WorkflowRecipe } from '../../shared/orchestration/factory/workflow-recipe'

const feature: WorkflowRecipe = {
  version: 1,
  name: 'Build, review, and ask',
  start: 'build',
  steps: [
    {
      id: 'build',
      role: 'builder',
      instructions:
        'Implement the task and run the checks appropriate to the changed code. Report evidence and limitations.',
      next: [{ to: 'review' }]
    },
    {
      id: 'review',
      role: 'reviewer',
      instructions:
        'Review the exact change and its verification independently. Report actionable findings or a clean verdict.',
      next: [
        { to: 'build', when: 'actionable findings remain' },
        { to: 'human-gate', when: 'the review is clean' }
      ]
    },
    {
      id: 'human-gate',
      role: 'person',
      instructions:
        'Present the change, review verdict, and local verification. Stop here for the person to decide.',
      asks: 'Is this change ready to finish? Publishing, merging, or deploying requires separate explicit permission.',
      next: [
        { to: 'end', when: 'the person accepts the result' },
        { to: 'build', when: 'the person requests changes' }
      ]
    }
  ]
}

export const FACTORY_TEMPLATE: Readonly<Record<string, string>> = {
  'factory.json': `${JSON.stringify({ version: 1, name: 'Repository factory' }, null, 2)}\n`,
  'roles/builder.md':
    '# Builder\n\nImplement the requested change. Follow AGENTS.md and repository checks. Report what changed, proof, and remaining risks. Stop after two failed repairs and ask for a design decision.\n',
  'roles/reviewer.md':
    '# Reviewer\n\nReview the exact revision independently. Read the changed code and check its producer and consumer. Report findings with file locations and evidence. Do not edit, commit, merge, or approve your own work.\n',
  'workflows/feature.json': `${JSON.stringify(feature, null, 2)}\n`,
  'README.md':
    '# Repository factory\n\nCommit this folder with your project. Roles are Markdown; workflows are versioned JSON. No provider or model is selected for you.\n\nRun from the workspace root:\n\n- `orca factory check` validates every workflow and referenced role.\n- `orca factory brief feature --spec "Describe the change"` previews the coordinator brief.\n- `orca orchestration worker-start --factory-workflow feature --spec "Describe the change" --agent <your-agent> --worktree current` starts a coordinator using that brief. Follow your existing provider and quota permissions.\n\nEdit the role pages and workflow steps to match the repository. Each step has an id, role, instructions, and next routes. A route names a step or end. Multiple routes each need a when condition. Only the reserved role person may declare asks; every person-step route needs a decision-dependent when. A person step waits for a person through Orca orchestration. Conditions and approvals are interpreted by the coordinator; they are not runtime-enforced tool permissions.\n\nThe CLI reads .orca/factory in the current directory only. It works in folder workspaces without Git. For an SSH or remote workspace, run the command on the host containing the files, as with --spec-file; --environment does not move local files. Generated briefs are snapshots, so edits apply on the next compile. Existing files are never overwritten by init.\n'
}
