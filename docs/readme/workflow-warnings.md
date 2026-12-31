# Workflow time and cost warnings

`.orca/workflow-warnings.json` declares when a workflow or one run should warn. `orca warnings status` compares the elapsed time, cost, and token count you pass with those limits. A crossed limit is a warning. The command does not stop, cancel, or mark the run failed, and a warning still exits 0. Invalid files and numbers exit as an argument error.

```json
{
  "version": 1,
  "defaults": { "warnAfterMinutes": 90 },
  "workflows": {
    "review": { "warnAfterMinutes": 45, "warnCostUsd": 8, "warnTokens": 400000 }
  },
  "runs": {
    "run_preview": { "warnAfterMinutes": 15, "warnCostUsd": 1 }
  }
}
```

`orca warnings init` writes that example only when the file is absent. `orca warnings check` validates it. Limits are whole minutes from 1 to 10080, a positive USD amount with at most two decimals up to 100000, or a whole token count. A block must name at least one. Ids are lowercase. Workflow ids use hyphens. Run ids may also use underscores. Windows device names are rejected. The file is at most 64 KiB and must be a regular file inside the current directory.

A named run uses that run's block alone. Otherwise a named workflow uses that workflow's block alone. Otherwise `defaults` apply. Fields are not inherited from the broader block, so a run that should keep a cost limit repeats it. An unknown workflow or run id is an error.

```sh
orca warnings status --workflow review --elapsed-ms 3000000 --cost-usd 9.10 --tokens 410000
```

Pass `--elapsed-ms`, or both `--started-at` and `--now`, as epoch milliseconds. A later start time begins a new window. Omit `--cost-usd` or `--tokens` when that number was not measured. An omitted number is unknown, not zero, and cannot cross its limit. This command does not read a provider bill. The same evaluator is previewed in Settings under Agent orchestration. That preview does not read the workspace file and does not change a run.

Run the commands on the workspace host. `--environment` and `--pairing-code` are refused.
