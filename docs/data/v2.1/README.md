# Result files for the v2.1 run of 20 to 23 Dec 2026

One file for each tool and model, 162 attempts each, behind [RESULTS-V2-1.md](../../RESULTS-V2-1.md). Each attempt has its
checks, score, tokens, cost, turns, time and the first server-side script it ran.

```bash
node bin/snbench.mjs report docs/data/v2.1/*-opus-5-5.json
```

- `grading_version` is `required-optional-v4`.
- `attempts` are the ones the tables use. `discarded` holds the attempts that were thrown out and run again, with a
  `rerun_reason` where one was written down.
- `commit` is the snbench commit the run started on, and `resumed` lists each time it was picked up again.
- `merged_runs`, on the snu files, names the separate runs that hold the tickets where a person confirms an install.
- `regraded` marks an attempt graded again without a rerun: when, why, the score it had and the check that had failed.
- Local paths are replaced with `<path>` and instance names with `<instance>`. Transcripts are not published, as they hold
  whatever the agent read off the instance.
