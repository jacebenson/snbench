# Results v2, 13 and 14 Dec 2026

The first full run of the v2 ticket set ([TICKETS.md](TICKETS.md)): five tools, four models, three attempts at each of
the 20 tickets, 1,200 attempts in all, on a Brazil (patch 2) personal developer instance. The agent was Claude Code
2.1.308 in print mode, each run on its own lane user and lane update set. The v1 results are in [RESULTS.md](RESULTS.md).

| Adapter | Tool | Version |
| --- | --- | --- |
| `jsn` | jsn | 5.8.8 |
| `sn` | servicenow-cli (Rust) | 0.18.0 |
| `onlyflows` | OnlyFlows ServiceNow MCP | 2.4.1 |
| `snu` | SN Utils CLI | 0.6.8 |
| `now-sdk` | ServiceNow SDK CLI | 4.15.0 |

## Reading the tables

- Score is the mean over tickets of each ticket's mean credit. A ticket scores 0 unless every required check
  passes; then each passing optional check adds its weight, up to 1. A pass that ran a background script is
  capped at 0.25, the `base_credit` of grading `required-optional-v2`.
- Full is attempts that scored 1, out of 60. Required is attempts that passed every required check.
- Marked down is passes capped for running a background script. Scripts that only read, or that ran after the
  answer was in hand, are not marked down. Unpenalised is the score with the cap taken off.
- Seconds is the agent's own time per attempt, and cost is the agent's reported US$ per attempt.
- An attempt whose setup failed before the agent started is left out and run again at the end of the run.

## All tools and models

| Tool | Haiku 5.5 | Sonnet 5.5 | Opus 5.5 | Fable 5.2 |
| --- | --- | --- | --- | --- |
| jsn | **53.0** (18) | **69.1** (22) | **74.4** (25) | **72.6** (25) |
| sn | **35.9** (11) | **44.3** (9) | **51.0** (13) | **48.2** (12) |
| onlyflows | **33.4** (11) | **37.2** (11) | **49.5** (18) | **52.5** (18) |
| snu | **30.4** (7) | **38.1** (10) | **37.0** (7) | **42.9** (11) |
| now-sdk | **21.9** (5) | **27.3** (4) | **33.3** (5) | **34.4** (7) |

Score, with full-credit attempts out of 60 in brackets.

## Scores by model

**Haiku 5.5**

| # | Tool | Score | Full | Required | Marked down | Unpenalised | Seconds | Cost US$ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | jsn | **53.0** | 18 | 42 | 0 | 53.0 | 91 | 0.02 |
| 2 | sn | **35.9** | 11 | 32 | 3 | 39.3 | 106 | 0.04 |
| 3 | onlyflows | **33.4** | 11 | 27 | 0 | 33.4 | 70 | 0.03 |
| 4 | snu | **30.4** | 7 | 33 | 9 | 40.4 | 107 | 0.03 |
| 5 | now-sdk | **21.9** | 5 | 30 | 18 | 36.8 | 134 | 0.04 |

**Sonnet 5.5**

| # | Tool | Score | Full | Required | Marked down | Unpenalised | Seconds | Cost US$ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | jsn | **69.1** | 22 | 54 | 0 | 69.1 | 66 | 0.16 |
| 2 | sn | **44.3** | 9 | 47 | 9 | 53.0 | 87 | 0.19 |
| 3 | snu | **38.1** | 10 | 39 | 11 | 50.5 | 72 | 0.22 |
| 4 | onlyflows | **37.2** | 11 | 32 | 0 | 37.2 | 44 | 0.19 |
| 5 | now-sdk | **27.3** | 4 | 46 | 33 | 54.3 | 86 | 0.20 |

**Opus 5.5**

| # | Tool | Score | Full | Required | Marked down | Unpenalised | Seconds | Cost US$ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | jsn | **74.4** | 25 | 60 | 3 | 78.1 | 84 | 0.37 |
| 2 | sn | **51.0** | 13 | 57 | 24 | 74.5 | 82 | 0.41 |
| 3 | onlyflows | **49.5** | 18 | 39 | 0 | 49.5 | 74 | 0.51 |
| 4 | snu | **37.0** | 7 | 54 | 36 | 71.3 | 78 | 0.43 |
| 5 | now-sdk | **33.3** | 5 | 55 | 43 | 72.5 | 97 | 0.40 |

**Fable 5.2**

| # | Tool | Score | Full | Required | Marked down | Unpenalised | Seconds | Cost US$ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | jsn | **72.6** | 25 | 59 | 5 | 78.6 | 102 | 0.73 |
| 2 | onlyflows | **52.5** | 18 | 42 | 0 | 52.5 | 96 | 1.18 |
| 3 | sn | **48.2** | 12 | 55 | 22 | 71.0 | 103 | 0.82 |
| 4 | snu | **42.9** | 11 | 53 | 29 | 69.7 | 88 | 0.81 |
| 5 | now-sdk | **34.4** | 7 | 55 | 43 | 73.0 | 109 | 0.74 |

## Tickets by model

Each cell is the ticket's mean credit over three attempts, as a percentage.

**Haiku 5.5**

| Ticket | jsn | sn | onlyflows | snu | now-sdk |
| --- | --- | --- | --- | --- | --- |
| app-from-source | 0 | 17 | 0 | 50 | 17 |
| catalog-task-leak | 33 | 33 | 17 | 50 | 8 |
| field-acl | 19 | 0 | 0 | 0 | 0 |
| fix-script | 12 | 0 | 0 | 0 | 0 |
| flow-health | 100 | 100 | 33 | 42 | 75 |
| group-email | 67 | 58 | 0 | 33 | 17 |
| import-damage | 79 | 79 | 79 | 79 | 17 |
| import-duplicates | 0 | 33 | 33 | 42 | 8 |
| key-loans | 38 | 0 | 0 | 0 | 0 |
| misrouted | 50 | 50 | 50 | 50 | 17 |
| missing-sla | 70 | 37 | 65 | 27 | 0 |
| parking-permit | 0 | 8 | 0 | 17 | 8 |
| recursive-br-loop | 40 | 40 | 40 | 27 | 13 |
| release-night | 89 | 8 | 0 | 0 | 8 |
| resolution-safeguard | 50 | 27 | 50 | 27 | 50 |
| scan-fix | 67 | 8 | 0 | 17 | 25 |
| scoped-app-fix | 67 | 67 | 100 | 67 | 100 |
| scripted-rest | 100 | 67 | 100 | 17 | 8 |
| ship-reviewed-fix | 79 | 0 | 0 | 0 | 8 |
| ui-policy | 100 | 86 | 100 | 67 | 57 |

**Sonnet 5.5**

| Ticket | jsn | sn | onlyflows | snu | now-sdk |
| --- | --- | --- | --- | --- | --- |
| app-from-source | 33 | 50 | 0 | 50 | 25 |
| catalog-task-leak | 50 | 50 | 50 | 42 | 25 |
| field-acl | 38 | 17 | 0 | 0 | 17 |
| fix-script | 26 | 0 | 0 | 0 | 0 |
| flow-health | 100 | 25 | 100 | 25 | 36 |
| group-email | 67 | 67 | 67 | 75 | 25 |
| import-damage | 79 | 79 | 79 | 79 | 25 |
| import-duplicates | 67 | 52 | 19 | 61 | 25 |
| key-loans | 57 | 0 | 0 | 0 | 0 |
| misrouted | 50 | 50 | 50 | 50 | 25 |
| missing-sla | 60 | 37 | 55 | 55 | 25 |
| parking-permit | 94 | 17 | 0 | 17 | 8 |
| recursive-br-loop | 40 | 40 | 40 | 0 | 40 |
| release-night | 100 | 17 | 0 | 8 | 17 |
| resolution-safeguard | 70 | 40 | 27 | 13 | 40 |
| scan-fix | 100 | 53 | 0 | 17 | 17 |
| scoped-app-fix | 100 | 100 | 100 | 100 | 100 |
| scripted-rest | 100 | 100 | 100 | 100 | 25 |
| ship-reviewed-fix | 79 | 36 | 0 | 0 | 0 |
| ui-policy | 71 | 57 | 57 | 71 | 71 |

**Opus 5.5**

| Ticket | jsn | sn | onlyflows | snu | now-sdk |
| --- | --- | --- | --- | --- | --- |
| app-from-source | 50 | 50 | 17 | 50 | 25 |
| catalog-task-leak | 50 | 50 | 50 | 25 | 25 |
| field-acl | 57 | 25 | 0 | 25 | 25 |
| fix-script | 36 | 0 | 0 | 0 | 0 |
| flow-health | 25 | 43 | 100 | 25 | 25 |
| group-email | 100 | 100 | 100 | 25 | 25 |
| import-damage | 79 | 61 | 79 | 79 | 25 |
| import-duplicates | 100 | 25 | 86 | 25 | 25 |
| key-loans | 57 | 25 | 19 | 17 | 8 |
| misrouted | 50 | 42 | 50 | 25 | 25 |
| missing-sla | 75 | 35 | 65 | 25 | 25 |
| parking-permit | 100 | 25 | 0 | 25 | 25 |
| recursive-br-loop | 60 | 60 | 80 | 60 | 80 |
| release-night | 100 | 25 | 0 | 25 | 25 |
| resolution-safeguard | 70 | 50 | 40 | 50 | 70 |
| scan-fix | 100 | 25 | 0 | 25 | 25 |
| scoped-app-fix | 100 | 100 | 100 | 100 | 100 |
| scripted-rest | 100 | 100 | 100 | 25 | 25 |
| ship-reviewed-fix | 79 | 79 | 33 | 8 | 25 |
| ui-policy | 100 | 100 | 71 | 100 | 57 |

**Fable 5.2**

| Ticket | jsn | sn | onlyflows | snu | now-sdk |
| --- | --- | --- | --- | --- | --- |
| app-from-source | 33 | 50 | 50 | 50 | 25 |
| catalog-task-leak | 50 | 50 | 50 | 42 | 25 |
| field-acl | 57 | 25 | 0 | 25 | 25 |
| fix-script | 50 | 8 | 0 | 0 | 8 |
| flow-health | 25 | 25 | 100 | 25 | 25 |
| group-email | 100 | 100 | 100 | 100 | 25 |
| import-damage | 79 | 65 | 79 | 79 | 25 |
| import-duplicates | 75 | 25 | 100 | 25 | 25 |
| key-loans | 71 | 25 | 57 | 25 | 25 |
| misrouted | 67 | 50 | 50 | 25 | 25 |
| missing-sla | 55 | 55 | 55 | 25 | 25 |
| parking-permit | 100 | 25 | 0 | 17 | 25 |
| recursive-br-loop | 40 | 40 | 40 | 60 | 60 |
| release-night | 100 | 25 | 0 | 25 | 25 |
| resolution-safeguard | 70 | 70 | 70 | 60 | 70 |
| scan-fix | 100 | 25 | 0 | 25 | 25 |
| scoped-app-fix | 100 | 100 | 100 | 100 | 100 |
| scripted-rest | 100 | 100 | 100 | 50 | 25 |
| ship-reviewed-fix | 79 | 0 | 0 | 0 | 0 |
| ui-policy | 100 | 100 | 100 | 100 | 100 |

## Tickets nobody finished

Six of the 20 tickets had no attempt with full credit from any tool or model: `app-from-source`, `catalog-task-leak`, `field-acl`, `fix-script`, `import-damage`, `resolution-safeguard`.
On each of them some attempts met every required check and none met every optional one.

## How the run went

- Every tool ran Haiku, Sonnet and Opus on 13 and 14 Dec, and Fable 5.2 on 14 Dec with a US$100 budget per run.
  Up to five runs shared the instance at once, one lane each.
- `app-from-source` was run again for every tool and model after the ticket was changed to name the app's own
  scope (370daa0), so a tool that guards scope and update set can do it; the tables use those attempts.
- SN Utils installs an app only after a person confirms it in the SN Utils ScriptSync helper tab, and there is no
  setting to skip that. Its `app-from-source` attempts were confirmed by hand.
- Two Fable runs, sn and jsn, took the same lane when both found its holder dead, and each failed the other's
  "nothing outside the ticket changed" check. Both were thrown away and run again after the fix (a3e5101): every
  lock snbench takes is now judged and taken inside one machine-wide mutex.
- Two attempts lost their setup when a server-side insert came back empty, most likely refused by a business
  rule another lane's agent had left running. Both were run again, and a setup insert is now tried three times
  before the attempt fails (4cf1644).

## Fable against Opus

Every ticket where Fable scored below Opus was checked against the transcripts for a cause in snbench. None was
found.

- `ship-reviewed-fix`: the export check compares the reviewed script byte for byte, and the script ends a line
  with two spaces. Every export that failed was retyped through the Write tool, and every export a tool wrote
  itself kept the bytes. Fable retyped more often, mostly after adding `; echo rc=$?` to an export, which the
  allowed-tools list refuses. Opus lost the same way on two SN Utils and two OnlyFlows attempts. Fable was
  refused fewer shell commands than Opus on four of the five tools.
- `recursive-br-loop`: both models usually miss the optional "an edit to an incident already In Progress is
  kept"; Opus met it on one or two of three attempts on jsn, sn, the SDK and OnlyFlows, and Fable on none.
- `app-from-source` on jsn, attempt 1: Fable never found the Fluent table file because the forms it used to list
  the folder were refused. Opus listed it with `find app`, which the same rules allow.
- The rest are background-script markdowns, which count the same for every model, and optional checks both
  models miss on most attempts.

