# Result files for the v2 runs of 13 to 17 Dec 2026

One file for each tool and model, 60 attempts each, behind [RESULTS-V2.md](../../RESULTS-V2.md). Each attempt has its checks,
score, tokens, cost, turns, time and the first background script it ran.

```bash
node bin/snbench.mjs report docs/data/v2/*-opus-5-5.json
```

- `grading_version` is `required-optional-v3`: the attempts are as they ran, with the credit worked out again on 20 Dec 2026.
- `app-from-source` was reworded part way through, so the runs that had already met it ran it again. Those attempts are in
  `attempts`, the ones they replaced are in `replaced` with the credit they had then, and `app_from_source_run` names the
  second run. The other runs met only the new wording.
- `regraded` on an attempt says it was corrected later: when, why, the score it had and the check that had failed.
- `blocked_by` marks an attempt that another attempt's business rule stopped.
- Local paths are replaced with `<path>`. Transcripts are not published, as they hold whatever the agent read off the instance.
