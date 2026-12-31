# Repository workflow recipes

Orca can keep a team's workflow beside its code and compile it into instructions for an existing orchestration coordinator. This adds repository authoring to Orca's current tasks, workers, questions, and gates.

From a workspace root, including a folder workspace without Git:

```sh
orca factory init
orca factory check
orca factory brief feature --spec "Add CSV export while preserving Unicode values"
```

`init` adds five files under `.orca/factory` and preserves every existing file. It does not change AGENTS.md, install providers, select a model, run setup scripts, or create a commit. Review the generated files and commit them with the project.

```text
.orca/factory/
  factory.json             version and factory name
  roles/builder.md          editable role instructions
  roles/reviewer.md         independent review instructions
  workflows/feature.json    steps, conditions, and person gates
  README.md                 local usage
```

To dispatch the compiled brief through normal Orca supervision:

```sh
orca orchestration worker-start --factory-workflow feature \
  --spec "Add CSV export while preserving Unicode values" \
  --agent <authorized-agent> --worktree current
```

The existing provider permissions, quota policy, worker depth, and Run authority still apply. A recipe does not grant permission to start additional agents. Select the coordinator agent explicitly as with any worker start. Previewing or validating a recipe never launches an agent. `--spec-file` and JSON output are supported. For a retry, use the existing request or Task/Dispatch recovery commands without `--factory-workflow`: the original brief is already captured in the Task.

## Format

`factory.json` is `{ "version": 1, "name": "Repository factory" }`. Each role is a nonempty Markdown page. Workflow ids and role ids use lowercase letters, digits, and hyphens, starting with a letter, up to 64 characters. Windows device names such as `aux` and `con` are rejected on every host. The reserved role `person` needs no role file.

A workflow is strict versioned JSON. Unknown fields fail validation rather than appearing to install an unsupported policy:

```json
{
  "version": 1,
  "name": "Review a change",
  "start": "build",
  "steps": [
    {
      "id": "build",
      "role": "builder",
      "instructions": "Implement the change and record local verification.",
      "next": [{ "to": "review" }]
    },
    {
      "id": "review",
      "role": "reviewer",
      "instructions": "Review the exact revision independently.",
      "next": [
        { "to": "build", "when": "actionable findings remain" },
        { "to": "accept", "when": "the review is clean" }
      ]
    },
    {
      "id": "accept",
      "role": "person",
      "instructions": "Present the result and evidence.",
      "asks": "Accept this result?",
      "next": [{ "to": "end" }]
    }
  ]
}
```

Every step must be reachable from `start` and have some route to `end`. Duplicate ids, unknown targets, unconditional routes mixed with conditional branches, missing role pages, and person steps without a question are rejected. Up to 50 steps and 20 outgoing routes per step are supported. Files are limited to 64 KiB, and the combined brief must fit the existing worker-start prompt budget. Factory directories and role/workflow files must be regular filesystem entries, not symlinks.

Conditions are plain language for the coordinator. It dispatches agent steps, inspects their reported evidence, loops back on findings, and asks for help if conditions are ambiguous or a repair fails twice. At `asks`, it uses Orca's existing question/gate flow and waits for the person's answer. These are agent instructions, not a deterministic executor or runtime-enforced approval/tool boundary. No time/cost warning policy or automatic provider failover is added by a recipe.

## Hosts and compatibility

Files are read from `.orca/factory` in the CLI's current directory, without searching parents or assuming a Git worktree. Factory authoring commands reject explicit remote environment selectors. Run them on the SSH or remote workspace host. `worker-start --factory-workflow` reads caller-side files exactly as `--spec-file` does and transfers the resulting snapshot through the normal worker launch path; it never tries to read a remote path as a local one.

This is an Orca recipe format inspired by OpenFactory's repository roles and workflows. It is not an OpenFactory format importer or an implementation of its complete standard. JSON provides a small, strict graph contract; role prose stays in Markdown. The generated factory name is editable, and the format version starts at 1 independently of product release numbering.
