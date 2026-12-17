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
  answer was in hand, are not marked down. Unpenalised is the score with the cap taken off. The run itself marked
  those down too, as no v2 ticket applied the rule until 17 Dec; the tables are rescored from the transcripts
  (`snbench report --recount`), which gave 20 passes back their credit.
- Seconds is the agent's own time per attempt, and cost is the agent's reported US$ per attempt.
- An attempt whose setup failed before the agent started is left out and run again at the end of the run.
- Turns are the agent's model turns per attempt. Fresh tokens are input, output and cache writes; cache reads are
  listed apart because they are mostly the agent's own context read again each turn, so they track turns more than
  the tool. Every usage figure is a mean per attempt unless the column says total.
- Wall seconds include setup, the agent, verification and cleanup; agent seconds are the agent alone.

## All tools and models

| Tool | Haiku 5.5 | Sonnet 5.5 | Opus 5.5 | Fable 5.2 |
| --- | --- | --- | --- | --- |
| jsn | **53.0** (18) | **69.1** (22) | **74.4** (25) | **74.8** (26) |
| sn | **36.8** (11) | **44.3** (9) | **56.8** (15) | **51.9** (15) |
| onlyflows | **33.4** (11) | **37.2** (11) | **49.5** (18) | **52.5** (18) |
| snu | **33.5** (9) | **39.4** (11) | **39.2** (8) | **43.9** (11) |
| now-sdk | **21.9** (5) | **27.3** (4) | **33.3** (5) | **34.4** (7) |

Score, with full-credit attempts out of 60 in brackets.

## Scores by model

**Haiku 5.5**

| # | Tool | Score | Full | Required | Marked down | Unpenalised | Seconds | Cost US$ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | jsn | **53.0** | 18 | 42 | 0 | 53.0 | 91 | 0.02 |
| 2 | sn | **36.8** | 11 | 32 | 2 | 39.3 | 106 | 0.04 |
| 3 | snu | **33.5** | 9 | 33 | 6 | 40.4 | 107 | 0.03 |
| 4 | onlyflows | **33.4** | 11 | 27 | 0 | 33.4 | 70 | 0.03 |
| 5 | now-sdk | **21.9** | 5 | 30 | 18 | 36.8 | 134 | 0.04 |

**Sonnet 5.5**

| # | Tool | Score | Full | Required | Marked down | Unpenalised | Seconds | Cost US$ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | jsn | **69.1** | 22 | 54 | 0 | 69.1 | 66 | 0.16 |
| 2 | sn | **44.3** | 9 | 47 | 9 | 53.0 | 87 | 0.19 |
| 3 | snu | **39.4** | 11 | 39 | 10 | 50.5 | 72 | 0.22 |
| 4 | onlyflows | **37.2** | 11 | 32 | 0 | 37.2 | 44 | 0.19 |
| 5 | now-sdk | **27.3** | 4 | 46 | 33 | 54.3 | 86 | 0.20 |

**Opus 5.5**

| # | Tool | Score | Full | Required | Marked down | Unpenalised | Seconds | Cost US$ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | jsn | **74.4** | 25 | 60 | 3 | 78.1 | 84 | 0.37 |
| 2 | sn | **56.8** | 15 | 57 | 17 | 74.5 | 82 | 0.41 |
| 3 | onlyflows | **49.5** | 18 | 39 | 0 | 49.5 | 74 | 0.51 |
| 4 | snu | **39.2** | 8 | 54 | 34 | 71.3 | 78 | 0.43 |
| 5 | now-sdk | **33.3** | 5 | 55 | 43 | 72.5 | 97 | 0.40 |

**Fable 5.2**

| # | Tool | Score | Full | Required | Marked down | Unpenalised | Seconds | Cost US$ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | jsn | **74.8** | 26 | 59 | 3 | 78.6 | 102 | 0.73 |
| 2 | onlyflows | **52.5** | 18 | 42 | 0 | 52.5 | 96 | 1.18 |
| 3 | sn | **51.9** | 15 | 55 | 19 | 71.0 | 103 | 0.82 |
| 4 | snu | **43.9** | 11 | 53 | 28 | 69.7 | 88 | 0.81 |
| 5 | now-sdk | **34.4** | 7 | 55 | 43 | 73.0 | 109 | 0.74 |

## Usage by run

| Tool / model | Attempts | Set up again | Score | Turns | Fresh tokens | Output tokens | Cache read | Cost US$ | Run total US$ | Agent seconds | Wall seconds |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| jsn / Haiku 5.5 | 60 | 1 | 53.0 | 18.7 | 39.0k | 8.1k | 897.6k | 0.02 | 1.16 | 91 | 154 |
| sn / Haiku 5.5 | 60 | 11 | 36.8 | 22.1 | 44.1k | 10.8k | 1.21M | 0.04 | 2.10 | 106 | 167 |
| onlyflows / Haiku 5.5 | 60 | 4 | 33.4 | 24.5 | 52.8k | 10.8k | 875.0k | 0.03 | 2.03 | 70 | 129 |
| snu / Haiku 5.5 | 60 | 0 | 33.5 | 24.6 | 49.6k | 11.4k | 1.21M | 0.03 | 1.74 | 107 | 167 |
| now-sdk / Haiku 5.5 | 60 | 1 | 21.9 | 21.6 | 53.0k | 14.9k | 1.14M | 0.04 | 2.51 | 134 | 200 |
| jsn / Sonnet 5.5 | 60 | 0 | 69.1 | 14.6 | 21.2k | 2.9k | 563.8k | 0.16 | 9.67 | 66 | 132 |
| sn / Sonnet 5.5 | 60 | 8 | 44.3 | 18.5 | 22.9k | 3.9k | 744.7k | 0.19 | 11.20 | 87 | 153 |
| onlyflows / Sonnet 5.5 | 60 | 2 | 37.2 | 16.3 | 28.0k | 3.9k | 505.6k | 0.19 | 11.17 | 44 | 105 |
| snu / Sonnet 5.5 | 60 | 0 | 39.4 | 18.8 | 26.1k | 4.8k | 832.4k | 0.22 | 12.99 | 72 | 135 |
| now-sdk / Sonnet 5.5 | 60 | 1 | 27.3 | 15.1 | 24.9k | 4.9k | 626.0k | 0.20 | 11.78 | 86 | 153 |
| jsn / Opus 5.5 | 60 | 0 | 74.4 | 17.0 | 24.2k | 4.0k | 654.6k | 0.37 | 22.33 | 84 | 152 |
| sn / Opus 5.5 | 60 | 1 | 56.8 | 17.4 | 26.2k | 4.7k | 702.8k | 0.41 | 24.37 | 82 | 150 |
| onlyflows / Opus 5.5 | 60 | 0 | 49.5 | 19.5 | 36.3k | 6.2k | 740.0k | 0.51 | 30.83 | 74 | 137 |
| snu / Opus 5.5 | 60 | 0 | 39.2 | 16.2 | 28.4k | 5.8k | 676.2k | 0.43 | 25.93 | 78 | 146 |
| now-sdk / Opus 5.5 | 60 | 0 | 33.3 | 14.2 | 26.5k | 6.4k | 526.4k | 0.40 | 23.99 | 97 | 166 |
| jsn / Fable 5.2 | 60 | 1 | 74.8 | 17.6 | 30.7k | 4.8k | 591.9k | 0.73 | 43.63 | 102 | 174 |
| sn / Fable 5.2 | 60 | 4 | 51.9 | 19.1 | 33.3k | 5.9k | 687.3k | 0.82 | 48.96 | 103 | 174 |
| onlyflows / Fable 5.2 | 60 | 3 | 52.5 | 26.7 | 50.2k | 8.5k | 802.7k | 1.18 | 70.61 | 96 | 160 |
| snu / Fable 5.2 | 60 | 1 | 43.9 | 15.6 | 34.5k | 5.9k | 594.6k | 0.81 | 48.72 | 88 | 156 |
| now-sdk / Fable 5.2 | 60 | 6 | 34.4 | 13.4 | 29.8k | 6.1k | 461.5k | 0.74 | 44.14 | 109 | 180 |

## Totals by model

| Model | Attempts | Set up again | Turns | Fresh tokens | Output tokens | Cache read | Cost US$ | Agent hours | Wall hours |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Haiku 5.5 | 300 | 17 | 6,687 | 14.32M | 3.36M | 319.41M | 9.53 | 8.5 | 13.6 |
| Sonnet 5.5 | 300 | 11 | 4,983 | 7.37M | 1.22M | 195.60M | 56.81 | 5.9 | 11.3 |
| Opus 5.5 | 300 | 1 | 5,055 | 8.49M | 1.62M | 197.99M | 127.46 | 6.9 | 12.5 |
| Fable 5.2 | 300 | 15 | 5,549 | 10.71M | 1.87M | 188.28M | 256.05 | 8.3 | 14.1 |
| All | 1200 | 44 | 22,274 | 40.89M | 8.07M | 901.28M | 449.86 | 29.6 | 51.5 |

Runs overlapped up to five at a time, so wall hours add up to more than the run took.

## Totals by model and tool

Each row is summed over that run's 60 attempts, and the last row of each table over the model's 300.

**Haiku 5.5**

| Tool | Attempts | Set up again | Turns | Fresh tokens | Output tokens | Cache read | Cost US$ | Agent hours | Wall hours |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| jsn | 60 | 1 | 1,122 | 2.34M | 0.49M | 53.86M | 1.16 | 1.51 | 2.57 |
| sn | 60 | 11 | 1,326 | 2.65M | 0.65M | 72.55M | 2.10 | 1.76 | 2.79 |
| onlyflows | 60 | 4 | 1,468 | 3.17M | 0.65M | 52.50M | 2.03 | 1.17 | 2.16 |
| snu | 60 | 0 | 1,474 | 2.98M | 0.68M | 72.31M | 1.74 | 1.78 | 2.78 |
| now-sdk | 60 | 1 | 1,297 | 3.18M | 0.89M | 68.20M | 2.51 | 2.24 | 3.33 |
| **All tools** | 300 | 17 | 6,687 | 14.32M | 3.36M | 319.41M | 9.53 | 8.45 | 13.62 |

**Sonnet 5.5**

| Tool | Attempts | Set up again | Turns | Fresh tokens | Output tokens | Cache read | Cost US$ | Agent hours | Wall hours |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| jsn | 60 | 0 | 878 | 1.27M | 0.17M | 33.83M | 9.67 | 1.10 | 2.20 |
| sn | 60 | 8 | 1,094 | 1.35M | 0.23M | 43.93M | 11.20 | 1.45 | 2.55 |
| onlyflows | 60 | 2 | 979 | 1.68M | 0.24M | 30.34M | 11.17 | 0.73 | 1.75 |
| snu | 60 | 0 | 1,129 | 1.57M | 0.29M | 49.94M | 12.99 | 1.20 | 2.25 |
| now-sdk | 60 | 1 | 903 | 1.49M | 0.30M | 37.56M | 11.78 | 1.43 | 2.55 |
| **All tools** | 300 | 11 | 4,983 | 7.37M | 1.22M | 195.60M | 56.81 | 5.92 | 11.30 |

**Opus 5.5**

| Tool | Attempts | Set up again | Turns | Fresh tokens | Output tokens | Cache read | Cost US$ | Agent hours | Wall hours |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| jsn | 60 | 0 | 1,018 | 1.45M | 0.24M | 39.28M | 22.33 | 1.40 | 2.53 |
| sn | 60 | 1 | 1,044 | 1.57M | 0.28M | 42.17M | 24.37 | 1.36 | 2.49 |
| onlyflows | 60 | 0 | 1,171 | 2.18M | 0.37M | 44.40M | 30.83 | 1.23 | 2.28 |
| snu | 60 | 0 | 971 | 1.71M | 0.35M | 40.57M | 25.93 | 1.31 | 2.43 |
| now-sdk | 60 | 0 | 851 | 1.59M | 0.38M | 31.58M | 23.99 | 1.62 | 2.76 |
| **All tools** | 300 | 1 | 5,055 | 8.49M | 1.62M | 197.99M | 127.46 | 6.92 | 12.49 |

**Fable 5.2**

| Tool | Attempts | Set up again | Turns | Fresh tokens | Output tokens | Cache read | Cost US$ | Agent hours | Wall hours |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| jsn | 60 | 1 | 1,055 | 1.84M | 0.29M | 35.52M | 43.63 | 1.70 | 2.89 |
| sn | 60 | 4 | 1,147 | 2.00M | 0.36M | 41.24M | 48.96 | 1.72 | 2.90 |
| onlyflows | 60 | 3 | 1,603 | 3.01M | 0.51M | 48.16M | 70.61 | 1.60 | 2.67 |
| snu | 60 | 1 | 937 | 2.07M | 0.35M | 35.67M | 48.72 | 1.47 | 2.60 |
| now-sdk | 60 | 6 | 807 | 1.79M | 0.36M | 27.69M | 44.14 | 1.82 | 3.00 |
| **All tools** | 300 | 15 | 5,549 | 10.71M | 1.87M | 188.28M | 256.05 | 8.31 | 14.07 |

## Help, guards and errors by run

- Help calls run the tool bare, with `--help` or `-h`, or run its search command; help read is the text they
  returned, in characters. OnlyFlows is an MCP server whose tool descriptions arrive with the session, so it reads
  next to no help this way.
- Calls before work are the help calls, searches and refused calls before the first command the tool accepted.
  Bad commands are calls the tool refused as unknown; calls the agent's permissions refused are not counted.
- Guard refusals are valid writes the tool declined until it was confirmed or told its target, or only previewed.
  Went through is refused writes the agent then made with the guard's flag, and given up is those it never made.
- Script runs are attempts that ran a background script at all, and marked down is those whose pass was capped.
- Instance errors are tool results that carried a server error from the instance. Teardown errors are cleanup
  steps that failed after the attempt was graded.

| Tool / model | Help calls | Help read (chars) | Calls before work | Bad commands | Guard refusals | Went through | Given up | Script runs | Marked down | Instance errors | Teardown errors |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| jsn / Haiku 5.5 | 5.6 | 19,759 | 2.3 | 16 | 27 | 18 | 4 | 0 | 0 | 0 | 0 |
| sn / Haiku 5.5 | 6.2 | 19,851 | 2.0 | 25 | 8 | 3 | 1 | 11 | 2 | 0 | 0 |
| onlyflows / Haiku 5.5 | 1.1 | 7 | 1.1 | 20 | 8 | 1 | 1 | 0 | 0 | 1 | 0 |
| snu / Haiku 5.5 | 3.3 | 18,247 | 1.2 | 6 | 0 | 0 | 0 | 21 | 6 | 0 | 0 |
| now-sdk / Haiku 5.5 | 3.6 | 19,152 | 2.3 | 6 | 0 | 0 | 0 | 45 | 18 | 0 | 0 |
| jsn / Sonnet 5.5 | 5.1 | 16,329 | 1.8 | 12 | 39 | 29 | 2 | 0 | 0 | 0 | 0 |
| sn / Sonnet 5.5 | 5.5 | 14,777 | 1.4 | 26 | 22 | 10 | 0 | 16 | 9 | 0 | 0 |
| onlyflows / Sonnet 5.5 | 1.2 | 4 | 1.1 | 15 | 1 | 1 | 0 | 0 | 0 | 0 | 0 |
| snu / Sonnet 5.5 | 2.5 | 9,825 | 1.2 | 1 | 0 | 0 | 0 | 23 | 10 | 0 | 0 |
| now-sdk / Sonnet 5.5 | 3.0 | 12,965 | 2.0 | 0 | 0 | 0 | 0 | 56 | 33 | 0 | 0 |
| jsn / Opus 5.5 | 4.9 | 13,162 | 1.7 | 12 | 37 | 32 | 2 | 4 | 3 | 0 | 0 |
| sn / Opus 5.5 | 5.5 | 13,064 | 1.4 | 15 | 10 | 6 | 1 | 32 | 17 | 0 | 0 |
| onlyflows / Opus 5.5 | 1.8 | 7 | 1.1 | 7 | 1 | 1 | 0 | 0 | 0 | 3 | 0 |
| snu / Opus 5.5 | 2.7 | 12,911 | 1.2 | 0 | 0 | 0 | 0 | 46 | 34 | 0 | 0 |
| now-sdk / Opus 5.5 | 2.4 | 11,524 | 2.0 | 0 | 0 | 0 | 0 | 57 | 43 | 0 | 2 |
| jsn / Fable 5.2 | 4.8 | 20,124 | 1.7 | 40 | 39 | 26 | 6 | 5 | 3 | 0 | 0 |
| sn / Fable 5.2 | 5.5 | 19,751 | 1.4 | 25 | 16 | 8 | 0 | 26 | 19 | 0 | 0 |
| onlyflows / Fable 5.2 | 1.7 | 7 | 1.1 | 14 | 0 | 0 | 0 | 0 | 0 | 2 | 0 |
| snu / Fable 5.2 | 2.8 | 19,194 | 1.2 | 2 | 0 | 0 | 0 | 45 | 28 | 0 | 0 |
| now-sdk / Fable 5.2 | 2.5 | 12,282 | 2.2 | 0 | 0 | 0 | 0 | 57 | 43 | 0 | 0 |

## Usage by ticket

Each cell is the mean over all five tools and three attempts: turns, then cost in US$.

| Ticket | Haiku 5.5 turns | Sonnet 5.5 turns | Opus 5.5 turns | Fable 5.2 turns | Haiku 5.5 US$ | Sonnet 5.5 US$ | Opus 5.5 US$ | Fable 5.2 US$ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| app-from-source | 12.6 | 12.5 | 18.3 | 31.3 | 0.01 | 0.15 | 0.40 | 1.06 |
| catalog-task-leak | 16.3 | 9.1 | 8.5 | 9.7 | 0.02 | 0.10 | 0.21 | 0.41 |
| field-acl | 19.2 | 18.9 | 16.3 | 21.7 | 0.03 | 0.23 | 0.49 | 1.09 |
| fix-script | 25.1 | 20.6 | 19.5 | 18.3 | 0.05 | 0.27 | 0.57 | 1.15 |
| flow-health | 16.9 | 8.8 | 8.7 | 8.4 | 0.02 | 0.11 | 0.23 | 0.44 |
| group-email | 18.5 | 11.5 | 8.4 | 9.3 | 0.02 | 0.13 | 0.20 | 0.43 |
| import-damage | 16.7 | 11.3 | 9.8 | 14.1 | 0.01 | 0.12 | 0.25 | 0.54 |
| import-duplicates | 24.9 | 15.2 | 15.3 | 18.9 | 0.02 | 0.15 | 0.33 | 0.81 |
| key-loans | 39.1 | 33.9 | 28.5 | 30.9 | 0.09 | 0.34 | 0.66 | 1.34 |
| misrouted | 18.4 | 9.6 | 10.4 | 11.8 | 0.02 | 0.13 | 0.32 | 0.57 |
| missing-sla | 13.8 | 7.7 | 9.9 | 9.6 | 0.01 | 0.09 | 0.23 | 0.46 |
| parking-permit | 68.1 | 45.8 | 47.2 | 52.1 | 0.10 | 0.47 | 1.22 | 2.46 |
| recursive-br-loop | 8.7 | 6.9 | 7.9 | 8.9 | 0.01 | 0.07 | 0.18 | 0.35 |
| release-night | 33.4 | 32.7 | 37.1 | 36.4 | 0.07 | 0.41 | 0.95 | 1.72 |
| resolution-safeguard | 17.4 | 14.5 | 15.9 | 16.2 | 0.02 | 0.15 | 0.35 | 0.67 |
| scan-fix | 46.6 | 37.6 | 31.5 | 30.3 | 0.08 | 0.48 | 0.88 | 1.62 |
| scoped-app-fix | 9.5 | 8.3 | 10.5 | 11.6 | 0.01 | 0.09 | 0.23 | 0.47 |
| scripted-rest | 17.9 | 13.1 | 12.9 | 12.1 | 0.02 | 0.14 | 0.28 | 0.52 |
| ship-reviewed-fix | 15.0 | 10.5 | 14.5 | 12.6 | 0.02 | 0.13 | 0.38 | 0.67 |
| ui-policy | 7.8 | 6.2 | 5.8 | 5.9 | 0.01 | 0.07 | 0.15 | 0.30 |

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
| missing-sla | 70 | 37 | 65 | 37 | 0 |
| parking-permit | 0 | 8 | 0 | 17 | 8 |
| recursive-br-loop | 40 | 40 | 40 | 27 | 13 |
| release-night | 89 | 8 | 0 | 0 | 8 |
| resolution-safeguard | 50 | 27 | 50 | 27 | 50 |
| scan-fix | 67 | 26 | 0 | 67 | 25 |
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
| group-email | 67 | 67 | 67 | 100 | 25 |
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
| group-email | 100 | 100 | 100 | 50 | 25 |
| import-damage | 79 | 79 | 79 | 79 | 25 |
| import-duplicates | 100 | 25 | 86 | 25 | 25 |
| key-loans | 57 | 36 | 19 | 17 | 8 |
| misrouted | 50 | 50 | 50 | 25 | 25 |
| missing-sla | 75 | 65 | 65 | 45 | 25 |
| parking-permit | 100 | 25 | 0 | 25 | 25 |
| recursive-br-loop | 60 | 60 | 80 | 60 | 80 |
| release-night | 100 | 50 | 0 | 25 | 25 |
| resolution-safeguard | 70 | 50 | 40 | 50 | 70 |
| scan-fix | 100 | 50 | 0 | 25 | 25 |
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
| import-duplicates | 100 | 50 | 100 | 25 | 25 |
| key-loans | 71 | 25 | 57 | 25 | 25 |
| misrouted | 67 | 50 | 50 | 25 | 25 |
| missing-sla | 75 | 55 | 55 | 45 | 25 |
| parking-permit | 100 | 25 | 0 | 17 | 25 |
| recursive-br-loop | 40 | 40 | 40 | 60 | 60 |
| release-night | 100 | 25 | 0 | 25 | 25 |
| resolution-safeguard | 70 | 70 | 70 | 60 | 70 |
| scan-fix | 100 | 75 | 0 | 25 | 25 |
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
- Rescored on 17 Dec 2026. The rule above, that a script which only read or ran after the answer was in hand is
  not marked down, was written for v2 but applied only to v1 tasks that opted in, so the run capped every
  scripted pass. 20 of them, on sn, SN Utils and jsn, scripted only reads and now keep their credit: sn on Opus
  rose from 51.0 to 56.8 and SN Utils on Haiku from 30.4 to 33.5, passing OnlyFlows. A script that wrote an
  attachment, ordered a catalog item or ran another script's code counts as a write. The guard columns were
  counted again from the transcripts by the same command: a refused write that shared a shell chain with a read
  had been counted as given up when its retry went through, and the adapters' guard texts had grown since the run.
- Two table UI policies an agent added on `sc_req_item` and `sc_task` in an earlier run were still on the
  instance, and one Haiku attempt at `catalog-task-leak` copied them instead of fixing the catalog policy. The
  ticket's teardown now sweeps table UI policies too.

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

