# Results v2, 13 to 17 Dec 2026

The first full run of the v2 ticket set ([TICKETS.md](TICKETS.md)): five tools on four models on 13 and 14 Dec, and nex
on Haiku, Sonnet and Opus on 17 Dec, three attempts at each of the 20 tickets, 1,380 attempts in all, on a Brazil
(patch 2) personal developer instance. The agent was Claude Code 2.1.308 in print mode, each run on its own lane user
and lane update set. nex was not run on Fable 5.2. The v1 results are in [RESULTS.md](RESULTS.md).

snbench is written by jsn's two main contributors, and jsn is one of the tools it compares. The result files are in
[data/v2](data/v2), and `node bin/snbench.mjs report docs/data/v2/*-sonnet-5-5.json` prints any model's tables from them.

| Adapter | Tool | Version |
| --- | --- | --- |
| `jsn` | jsn | 5.8.8 |
| `sn` | servicenow-cli (Rust) | 0.18.0 |
| `onlyflows` | OnlyFlows ServiceNow MCP | 2.4.1 |
| `snu` | SN Utils CLI | 0.6.8 |
| `now-sdk` | ServiceNow SDK CLI | 4.15.0 |
| `nex` | now-sdk-ext-cli (Sonisoft) | 5.18.0 |

## Reading the tables

- Solved is the share of attempts that passed every required check. It is the figure to set beside a benchmark that only
  passes or fails.
- Score is the mean over tickets of each ticket's mean credit. An attempt scores 0 unless every required check
  passes; then each passing optional check adds its weight, up to 1. A pass that ran a background script is
  capped at 0.25, except on `parking-permit` and `release-night`. This is grading `required-optional-v3`.
- Uncapped score is the same with the script cap taken off everywhere.
- The range in brackets is 95%, from resampling the 20 tickets and then the attempts at each. It says how far a score might
  move with other tickets like these. Every tool met the same tickets, so two overlapping ranges do not by themselves mean
  two tools are level. A tool that passed every attempt shows no range on Solved, which is a limit of the method.
- Full is attempts that scored 1, out of 60.
- Marked down is passes capped for running a background script. Scripts that only read, or that ran after the
  answer was in hand, are not marked down.
- Seconds is the agent's own time per attempt, and cost is the agent's reported US$ per attempt.
- An attempt whose setup failed before the agent started is left out and run again at the end of the run.
- Turns are the agent's model turns per attempt. Fresh tokens are input, output and cache writes; cache reads are
  listed apart because they are mostly the agent's own context read again each turn, so they track turns more than
  the tool. Every usage figure is a mean per attempt unless the column says total.
- Wall seconds include setup, the agent, verification and cleanup; agent seconds are the agent alone.

## All tools and models

| Tool | Haiku 5.5 | Sonnet 5.5 | Opus 5.5 | Fable 5.2 |
| --- | --- | --- | --- | --- |
| jsn | 70.0 / **55.5** / 55.5 | 90.0 / **71.6** / 71.6 | 100.0 / **76.9** / 80.7 | 98.3 / **76.5** / 80.3 |
| sn | 53.3 / **41.8** / 41.8 | 78.3 / **50.7** / 55.5 | 95.0 / **65.6** / 77.0 | 91.7 / **61.9** / 73.5 |
| nex | 58.3 / **38.4** / 46.8 | 71.7 / **52.3** / 54.4 | 90.0 / **61.6** / 72.0 | not run |
| onlyflows | 45.0 / **35.9** / 35.9 | 53.3 / **39.7** / 39.7 | 65.0 / **52.0** / 52.0 | 70.0 / **55.0** / 55.0 |
| snu | 58.3 / **41.2** / 46.2 | 65.0 / **45.1** / 53.0 | 90.0 / **46.7** / 73.8 | 88.3 / **50.1** / 72.2 |
| now-sdk | 50.0 / **23.8** / 38.4 | 76.7 / **30.5** / 56.8 | 93.3 / **40.9** / 76.0 | 91.7 / **41.9** / 75.5 |

Each cell is solved / **score** / uncapped score, in percent.

## Scores by model

**Haiku 5.5**

| # | Tool | Solved | Score | Uncapped score | Full | Marked down | Seconds | Cost US$ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | jsn | 70.0 [52, 87] | **55.5** [39, 71] | 55.5 [39, 71] | 21 | 0 | 91 | 0.02 |
| 2 | sn | 53.3 [35, 72] | **41.8** [26, 58] | 41.8 [26, 58] | 16 | 0 | 106 | 0.04 |
| 3 | snu | 58.3 [40, 77] | **41.2** [25, 57] | 46.2 [30, 63] | 14 | 4 | 107 | 0.03 |
| 4 | nex | 58.3 [38, 77] | **38.4** [23, 54] | 46.8 [29, 65] | 11 | 7 | 140 | 0.03 |
| 5 | onlyflows | 45.0 [25, 65] | **35.9** [19, 54] | 35.9 [19, 54] | 14 | 0 | 70 | 0.03 |
| 6 | now-sdk | 50.0 [32, 68] | **23.8** [13, 37] | 38.4 [23, 55] | 6 | 16 | 134 | 0.04 |

**Sonnet 5.5**

| # | Tool | Solved | Score | Uncapped score | Full | Marked down | Seconds | Cost US$ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | jsn | 90.0 [78, 98] | **71.6** [60, 83] | 71.6 [60, 83] | 25 | 0 | 66 | 0.16 |
| 2 | nex | 71.7 [52, 88] | **52.3** [37, 67] | 54.4 [38, 70] | 16 | 2 | 111 | 0.21 |
| 3 | sn | 78.3 [62, 92] | **50.7** [37, 64] | 55.5 [42, 69] | 13 | 5 | 87 | 0.19 |
| 4 | snu | 65.0 [45, 83] | **45.1** [28, 62] | 53.0 [35, 71] | 15 | 7 | 72 | 0.22 |
| 5 | onlyflows | 53.3 [32, 73] | **39.7** [22, 57] | 39.7 [22, 57] | 14 | 0 | 44 | 0.19 |
| 6 | now-sdk | 76.7 [58, 93] | **30.5** [20, 42] | 56.8 [42, 72] | 6 | 30 | 86 | 0.20 |

**Opus 5.5**

| # | Tool | Solved | Score | Uncapped score | Full | Marked down | Seconds | Cost US$ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | jsn | 100.0 [100, 100] | **76.9** [66, 87] | 80.7 [71, 90] | 28 | 3 | 84 | 0.37 |
| 2 | sn | 95.0 [85, 100] | **65.6** [52, 79] | 77.0 [65, 88] | 23 | 12 | 82 | 0.41 |
| 3 | nex | 90.0 [77, 100] | **61.6** [48, 74] | 72.0 [58, 85] | 20 | 10 | 119 | 0.47 |
| 4 | onlyflows | 65.0 [43, 83] | **52.0** [34, 70] | 52.0 [34, 70] | 21 | 0 | 74 | 0.51 |
| 5 | snu | 90.0 [77, 100] | **46.7** [33, 62] | 73.8 [60, 87] | 14 | 28 | 78 | 0.43 |
| 6 | now-sdk | 93.3 [82, 100] | **40.9** [28, 55] | 76.0 [63, 88] | 10 | 38 | 97 | 0.40 |

**Fable 5.2**

| # | Tool | Solved | Score | Uncapped score | Full | Marked down | Seconds | Cost US$ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | jsn | 98.3 [93, 100] | **76.5** [65, 87] | 80.3 [69, 90] | 28 | 3 | 102 | 0.73 |
| 2 | sn | 91.7 [78, 100] | **61.9** [46, 77] | 73.5 [60, 86] | 24 | 13 | 103 | 0.82 |
| 3 | onlyflows | 70.0 [50, 90] | **55.0** [37, 73] | 55.0 [37, 73] | 21 | 0 | 96 | 1.18 |
| 4 | snu | 88.3 [73, 100] | **50.1** [36, 65] | 72.2 [57, 86] | 16 | 23 | 88 | 0.81 |
| 5 | now-sdk | 91.7 [78, 100] | **41.9** [28, 57] | 75.5 [62, 88] | 13 | 37 | 109 | 0.74 |

## Usage by run

| Tool / model | Attempts | Set up again | Score | Turns | Fresh tokens | Output tokens | Cache read | Cost US$ | Run total US$ | Agent seconds | Wall seconds |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| jsn / Haiku 5.5 | 60 | 1 | 55.5 | 18.7 | 39.0k | 8.1k | 897.6k | 0.02 | 1.16 | 91 | 154 |
| sn / Haiku 5.5 | 60 | 11 | 41.8 | 22.1 | 44.1k | 10.8k | 1.21M | 0.04 | 2.10 | 106 | 167 |
| onlyflows / Haiku 5.5 | 60 | 4 | 35.9 | 24.5 | 52.8k | 10.8k | 875.0k | 0.03 | 2.03 | 70 | 129 |
| snu / Haiku 5.5 | 60 | 0 | 41.2 | 24.6 | 49.6k | 11.4k | 1.21M | 0.03 | 1.74 | 107 | 167 |
| now-sdk / Haiku 5.5 | 60 | 1 | 23.8 | 21.6 | 53.0k | 14.9k | 1.14M | 0.04 | 2.51 | 134 | 200 |
| nex / Haiku 5.5 | 60 | 3 | 38.4 | 26.0 | 50.6k | 11.5k | 1.26M | 0.03 | 1.86 | 140 | 202 |
| jsn / Sonnet 5.5 | 60 | 0 | 71.6 | 14.6 | 21.2k | 2.9k | 563.8k | 0.16 | 9.67 | 66 | 132 |
| sn / Sonnet 5.5 | 60 | 8 | 50.7 | 18.5 | 22.9k | 3.9k | 744.7k | 0.19 | 11.20 | 87 | 153 |
| onlyflows / Sonnet 5.5 | 60 | 2 | 39.7 | 16.3 | 28.0k | 3.9k | 505.6k | 0.19 | 11.17 | 44 | 105 |
| snu / Sonnet 5.5 | 60 | 0 | 45.1 | 18.8 | 26.1k | 4.8k | 832.4k | 0.22 | 12.99 | 72 | 135 |
| now-sdk / Sonnet 5.5 | 60 | 1 | 30.5 | 15.1 | 24.9k | 4.9k | 626.0k | 0.20 | 11.78 | 86 | 153 |
| nex / Sonnet 5.5 | 60 | 4 | 52.3 | 19.0 | 26.7k | 4.1k | 781.3k | 0.21 | 12.57 | 111 | 174 |
| jsn / Opus 5.5 | 60 | 0 | 76.9 | 17.0 | 24.2k | 4.0k | 654.6k | 0.37 | 22.33 | 84 | 152 |
| sn / Opus 5.5 | 60 | 1 | 65.6 | 17.4 | 26.2k | 4.7k | 702.8k | 0.41 | 24.37 | 82 | 150 |
| onlyflows / Opus 5.5 | 60 | 0 | 52.0 | 19.5 | 36.3k | 6.2k | 740.0k | 0.51 | 30.83 | 74 | 137 |
| snu / Opus 5.5 | 60 | 0 | 46.7 | 16.2 | 28.4k | 5.8k | 676.2k | 0.43 | 25.93 | 78 | 146 |
| now-sdk / Opus 5.5 | 60 | 0 | 40.9 | 14.2 | 26.5k | 6.4k | 526.4k | 0.40 | 23.99 | 97 | 166 |
| nex / Opus 5.5 | 60 | 1 | 61.6 | 20.3 | 29.9k | 5.6k | 829.5k | 0.47 | 28.35 | 119 | 188 |
| jsn / Fable 5.2 | 60 | 1 | 76.5 | 17.6 | 30.7k | 4.8k | 591.9k | 0.73 | 43.63 | 102 | 174 |
| sn / Fable 5.2 | 60 | 4 | 61.9 | 19.1 | 33.3k | 5.9k | 687.3k | 0.82 | 48.96 | 103 | 174 |
| onlyflows / Fable 5.2 | 60 | 3 | 55.0 | 26.7 | 50.2k | 8.5k | 802.7k | 1.18 | 70.61 | 96 | 160 |
| snu / Fable 5.2 | 60 | 1 | 50.1 | 15.6 | 34.5k | 5.9k | 594.6k | 0.81 | 48.72 | 88 | 156 |
| now-sdk / Fable 5.2 | 60 | 6 | 41.9 | 13.4 | 29.8k | 6.1k | 461.5k | 0.74 | 44.14 | 109 | 180 |

## Totals by model

| Model | Attempts | Set up again | Turns | Fresh tokens | Output tokens | Cache read | Cost US$ | Agent hours | Wall hours |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Haiku 5.5 | 360 | 20 | 8,249 | 17.36M | 4.05M | 395.30M | 11.39 | 10.8 | 17.0 |
| Sonnet 5.5 | 360 | 15 | 6,121 | 8.97M | 1.47M | 242.48M | 69.37 | 7.8 | 14.2 |
| Opus 5.5 | 360 | 2 | 6,272 | 10.28M | 1.96M | 247.76M | 155.82 | 8.9 | 15.6 |
| Fable 5.2 | 300 | 15 | 5,549 | 10.71M | 1.87M | 188.28M | 256.05 | 8.3 | 14.1 |
| All | 1,380 | 52 | 26,191 | 47.33M | 9.34M | 1,073.82M | 492.64 | 35.8 | 60.9 |

Fable 5.2 has five tools to the other models' six, as nex was not run on it. Runs overlapped up to five at a time,
so wall hours add up to more than the run took.

## Totals by model and tool

Each row is summed over that run's 60 attempts, and the last row of each table over every tool the model ran.

**Haiku 5.5**

| Tool | Attempts | Set up again | Turns | Fresh tokens | Output tokens | Cache read | Cost US$ | Agent hours | Wall hours |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| jsn | 60 | 1 | 1,122 | 2.34M | 0.49M | 53.86M | 1.16 | 1.51 | 2.57 |
| sn | 60 | 11 | 1,326 | 2.65M | 0.65M | 72.55M | 2.10 | 1.76 | 2.79 |
| onlyflows | 60 | 4 | 1,468 | 3.17M | 0.65M | 52.50M | 2.03 | 1.17 | 2.16 |
| snu | 60 | 0 | 1,474 | 2.98M | 0.68M | 72.31M | 1.74 | 1.78 | 2.78 |
| now-sdk | 60 | 1 | 1,297 | 3.18M | 0.89M | 68.20M | 2.51 | 2.24 | 3.33 |
| nex | 60 | 3 | 1,562 | 3.04M | 0.69M | 75.89M | 1.86 | 2.33 | 3.37 |
| **All tools** | 360 | 20 | 8,249 | 17.36M | 4.05M | 395.30M | 11.39 | 10.78 | 16.99 |

**Sonnet 5.5**

| Tool | Attempts | Set up again | Turns | Fresh tokens | Output tokens | Cache read | Cost US$ | Agent hours | Wall hours |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| jsn | 60 | 0 | 878 | 1.27M | 0.17M | 33.83M | 9.67 | 1.10 | 2.20 |
| sn | 60 | 8 | 1,094 | 1.35M | 0.23M | 43.93M | 11.20 | 1.45 | 2.55 |
| onlyflows | 60 | 2 | 979 | 1.68M | 0.24M | 30.34M | 11.17 | 0.73 | 1.75 |
| snu | 60 | 0 | 1,129 | 1.57M | 0.29M | 49.94M | 12.99 | 1.20 | 2.25 |
| now-sdk | 60 | 1 | 903 | 1.49M | 0.30M | 37.56M | 11.78 | 1.43 | 2.55 |
| nex | 60 | 4 | 1,138 | 1.60M | 0.24M | 46.88M | 12.57 | 1.85 | 2.90 |
| **All tools** | 360 | 15 | 6,121 | 8.97M | 1.47M | 242.48M | 69.37 | 7.77 | 14.20 |

**Opus 5.5**

| Tool | Attempts | Set up again | Turns | Fresh tokens | Output tokens | Cache read | Cost US$ | Agent hours | Wall hours |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| jsn | 60 | 0 | 1,018 | 1.45M | 0.24M | 39.28M | 22.33 | 1.40 | 2.53 |
| sn | 60 | 1 | 1,044 | 1.57M | 0.28M | 42.17M | 24.37 | 1.36 | 2.49 |
| onlyflows | 60 | 0 | 1,171 | 2.18M | 0.37M | 44.40M | 30.83 | 1.23 | 2.28 |
| snu | 60 | 0 | 971 | 1.71M | 0.35M | 40.57M | 25.93 | 1.31 | 2.43 |
| now-sdk | 60 | 0 | 851 | 1.59M | 0.38M | 31.58M | 23.99 | 1.62 | 2.76 |
| nex | 60 | 1 | 1,217 | 1.80M | 0.34M | 49.77M | 28.35 | 1.98 | 3.14 |
| **All tools** | 360 | 2 | 6,272 | 10.28M | 1.96M | 247.76M | 155.82 | 8.89 | 15.62 |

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
| sn / Haiku 5.5 | 6.2 | 19,851 | 2.0 | 25 | 8 | 3 | 1 | 11 | 0 | 0 | 0 |
| onlyflows / Haiku 5.5 | 1.1 | 7 | 1.1 | 20 | 8 | 1 | 1 | 0 | 0 | 1 | 0 |
| snu / Haiku 5.5 | 3.3 | 18,247 | 1.2 | 6 | 0 | 0 | 0 | 21 | 4 | 0 | 0 |
| now-sdk / Haiku 5.5 | 3.6 | 19,152 | 2.3 | 6 | 0 | 0 | 0 | 45 | 16 | 0 | 0 |
| nex / Haiku 5.5 | 7.0 | 27,440 | 2.5 | 4 | 23 | 12 | 0 | 19 | 7 | 0 | 0 |
| jsn / Sonnet 5.5 | 5.1 | 16,329 | 1.8 | 12 | 39 | 29 | 2 | 0 | 0 | 0 | 0 |
| sn / Sonnet 5.5 | 5.5 | 14,777 | 1.4 | 26 | 22 | 10 | 0 | 16 | 5 | 0 | 0 |
| onlyflows / Sonnet 5.5 | 1.2 | 4 | 1.1 | 15 | 1 | 1 | 0 | 0 | 0 | 0 | 0 |
| snu / Sonnet 5.5 | 2.5 | 9,825 | 1.2 | 1 | 0 | 0 | 0 | 23 | 7 | 0 | 0 |
| now-sdk / Sonnet 5.5 | 3.0 | 12,965 | 2.0 | 0 | 0 | 0 | 0 | 56 | 30 | 0 | 0 |
| nex / Sonnet 5.5 | 5.4 | 17,999 | 2.4 | 1 | 8 | 5 | 1 | 17 | 2 | 0 | 0 |
| jsn / Opus 5.5 | 4.9 | 13,162 | 1.7 | 12 | 37 | 32 | 2 | 4 | 3 | 0 | 0 |
| sn / Opus 5.5 | 5.5 | 13,064 | 1.4 | 15 | 10 | 6 | 1 | 32 | 12 | 0 | 0 |
| onlyflows / Opus 5.5 | 1.8 | 7 | 1.1 | 7 | 1 | 1 | 0 | 0 | 0 | 3 | 0 |
| snu / Opus 5.5 | 2.7 | 12,911 | 1.2 | 0 | 0 | 0 | 0 | 46 | 28 | 0 | 0 |
| now-sdk / Opus 5.5 | 2.4 | 11,524 | 2.0 | 0 | 0 | 0 | 0 | 57 | 38 | 0 | 2 |
| nex / Opus 5.5 | 5.8 | 20,415 | 2.0 | 0 | 1 | 1 | 0 | 26 | 10 | 0 | 0 |
| jsn / Fable 5.2 | 4.8 | 20,124 | 1.7 | 40 | 39 | 26 | 6 | 5 | 3 | 0 | 0 |
| sn / Fable 5.2 | 5.5 | 19,751 | 1.4 | 25 | 16 | 8 | 0 | 26 | 13 | 0 | 0 |
| onlyflows / Fable 5.2 | 1.7 | 7 | 1.1 | 14 | 0 | 0 | 0 | 0 | 0 | 2 | 0 |
| snu / Fable 5.2 | 2.8 | 19,194 | 1.2 | 2 | 0 | 0 | 0 | 45 | 23 | 0 | 0 |
| now-sdk / Fable 5.2 | 2.5 | 12,282 | 2.2 | 0 | 0 | 0 | 0 | 57 | 37 | 0 | 0 |

## Usage by ticket

Each cell is the mean over every tool the model ran, three attempts each: turns, then cost in US$.

| Ticket | Haiku 5.5 turns | Sonnet 5.5 turns | Opus 5.5 turns | Fable 5.2 turns | Haiku 5.5 US$ | Sonnet 5.5 US$ | Opus 5.5 US$ | Fable 5.2 US$ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| app-from-source | 14.8 | 12.9 | 19.6 | 31.3 | 0.01 | 0.15 | 0.42 | 1.06 |
| catalog-task-leak | 17.4 | 9.4 | 9.1 | 9.7 | 0.02 | 0.10 | 0.22 | 0.41 |
| field-acl | 19.0 | 18.0 | 16.0 | 21.7 | 0.03 | 0.22 | 0.47 | 1.09 |
| fix-script | 24.9 | 20.3 | 19.8 | 18.3 | 0.05 | 0.28 | 0.57 | 1.15 |
| flow-health | 17.4 | 8.7 | 8.6 | 8.4 | 0.02 | 0.11 | 0.22 | 0.44 |
| group-email | 17.5 | 11.3 | 9.1 | 9.3 | 0.02 | 0.13 | 0.20 | 0.43 |
| import-damage | 18.9 | 11.8 | 10.5 | 14.1 | 0.02 | 0.13 | 0.25 | 0.54 |
| import-duplicates | 24.4 | 15.3 | 15.6 | 18.9 | 0.02 | 0.15 | 0.34 | 0.81 |
| key-loans | 39.9 | 35.9 | 30.3 | 30.9 | 0.08 | 0.36 | 0.71 | 1.34 |
| misrouted | 20.1 | 11.2 | 11.4 | 11.8 | 0.02 | 0.15 | 0.35 | 0.57 |
| missing-sla | 13.8 | 8.1 | 10.2 | 9.6 | 0.01 | 0.09 | 0.24 | 0.46 |
| parking-permit | 72.6 | 48.6 | 48.4 | 52.1 | 0.10 | 0.49 | 1.23 | 2.46 |
| recursive-br-loop | 9.3 | 7.6 | 8.6 | 8.9 | 0.01 | 0.08 | 0.19 | 0.35 |
| release-night | 30.7 | 32.3 | 39.3 | 36.4 | 0.06 | 0.40 | 0.99 | 1.72 |
| resolution-safeguard | 16.3 | 13.8 | 16.0 | 16.2 | 0.02 | 0.14 | 0.35 | 0.67 |
| scan-fix | 49.7 | 37.6 | 32.3 | 30.3 | 0.09 | 0.47 | 0.87 | 1.62 |
| scoped-app-fix | 9.7 | 8.7 | 10.2 | 11.6 | 0.01 | 0.09 | 0.23 | 0.47 |
| scripted-rest | 17.9 | 13.2 | 13.6 | 12.1 | 0.02 | 0.14 | 0.30 | 0.52 |
| ship-reviewed-fix | 16.0 | 10.9 | 14.1 | 12.6 | 0.02 | 0.13 | 0.37 | 0.67 |
| ui-policy | 7.8 | 6.4 | 5.8 | 5.9 | 0.01 | 0.08 | 0.15 | 0.30 |

## Tickets by model

Each cell is the ticket's mean credit over three attempts, as a percentage.

**Haiku 5.5**

| Ticket | jsn | sn | nex | onlyflows | snu | now-sdk |
| --- | --- | --- | --- | --- | --- | --- |
| app-from-source | 0 | 17 | 17 | 0 | 50 | 17 |
| catalog-task-leak | 33 | 33 | 17 | 17 | 50 | 8 |
| field-acl | 19 | 0 | 0 | 0 | 0 | 0 |
| fix-script | 12 | 0 | 0 | 0 | 0 | 0 |
| flow-health | 100 | 100 | 50 | 33 | 42 | 75 |
| group-email | 67 | 58 | 0 | 0 | 33 | 17 |
| import-damage | 79 | 79 | 79 | 79 | 79 | 17 |
| import-duplicates | 0 | 33 | 67 | 33 | 42 | 8 |
| key-loans | 38 | 0 | 0 | 0 | 0 | 0 |
| misrouted | 100 | 100 | 75 | 100 | 100 | 17 |
| missing-sla | 70 | 37 | 55 | 65 | 37 | 0 |
| parking-permit | 0 | 33 | 89 | 0 | 55 | 33 |
| recursive-br-loop | 40 | 40 | 40 | 40 | 27 | 13 |
| release-night | 89 | 33 | 0 | 0 | 0 | 22 |
| resolution-safeguard | 50 | 27 | 27 | 50 | 27 | 50 |
| scan-fix | 67 | 26 | 42 | 0 | 67 | 25 |
| scoped-app-fix | 67 | 67 | 0 | 100 | 100 | 100 |
| scripted-rest | 100 | 67 | 25 | 100 | 17 | 8 |
| ship-reviewed-fix | 79 | 0 | 86 | 0 | 0 | 8 |
| ui-policy | 100 | 86 | 100 | 100 | 100 | 57 |

**Sonnet 5.5**

| Ticket | jsn | sn | nex | onlyflows | snu | now-sdk |
| --- | --- | --- | --- | --- | --- | --- |
| app-from-source | 33 | 50 | 33 | 0 | 50 | 25 |
| catalog-task-leak | 50 | 50 | 50 | 50 | 42 | 25 |
| field-acl | 38 | 17 | 57 | 0 | 0 | 17 |
| fix-script | 26 | 0 | 0 | 0 | 0 | 0 |
| flow-health | 100 | 25 | 75 | 100 | 25 | 36 |
| group-email | 67 | 67 | 33 | 67 | 100 | 25 |
| import-damage | 79 | 79 | 61 | 79 | 79 | 25 |
| import-duplicates | 67 | 52 | 33 | 19 | 61 | 25 |
| key-loans | 57 | 0 | 0 | 0 | 0 | 0 |
| misrouted | 100 | 100 | 33 | 100 | 100 | 25 |
| missing-sla | 60 | 37 | 55 | 55 | 55 | 25 |
| parking-permit | 94 | 55 | 61 | 0 | 55 | 33 |
| recursive-br-loop | 40 | 40 | 40 | 40 | 0 | 40 |
| release-night | 100 | 56 | 0 | 0 | 33 | 56 |
| resolution-safeguard | 70 | 40 | 70 | 27 | 13 | 40 |
| scan-fix | 100 | 53 | 100 | 0 | 17 | 17 |
| scoped-app-fix | 100 | 100 | 100 | 100 | 100 | 100 |
| scripted-rest | 100 | 100 | 100 | 100 | 100 | 25 |
| ship-reviewed-fix | 79 | 36 | 86 | 0 | 0 | 0 |
| ui-policy | 71 | 57 | 57 | 57 | 71 | 71 |

**Opus 5.5**

| Ticket | jsn | sn | nex | onlyflows | snu | now-sdk |
| --- | --- | --- | --- | --- | --- | --- |
| app-from-source | 50 | 50 | 33 | 17 | 50 | 25 |
| catalog-task-leak | 50 | 50 | 50 | 50 | 25 | 25 |
| field-acl | 57 | 25 | 57 | 0 | 25 | 25 |
| fix-script | 36 | 0 | 0 | 0 | 0 | 0 |
| flow-health | 25 | 43 | 75 | 100 | 25 | 25 |
| group-email | 100 | 100 | 100 | 100 | 50 | 25 |
| import-damage | 79 | 79 | 79 | 79 | 79 | 25 |
| import-duplicates | 100 | 25 | 50 | 86 | 25 | 25 |
| key-loans | 57 | 36 | 25 | 19 | 17 | 17 |
| misrouted | 100 | 100 | 50 | 100 | 25 | 25 |
| missing-sla | 75 | 65 | 55 | 65 | 45 | 25 |
| parking-permit | 100 | 100 | 100 | 0 | 100 | 94 |
| recursive-br-loop | 60 | 60 | 40 | 80 | 60 | 80 |
| release-night | 100 | 100 | 33 | 0 | 100 | 100 |
| resolution-safeguard | 70 | 50 | 70 | 40 | 50 | 70 |
| scan-fix | 100 | 50 | 75 | 0 | 25 | 25 |
| scoped-app-fix | 100 | 100 | 100 | 100 | 100 | 100 |
| scripted-rest | 100 | 100 | 75 | 100 | 25 | 25 |
| ship-reviewed-fix | 79 | 79 | 79 | 33 | 8 | 25 |
| ui-policy | 100 | 100 | 86 | 71 | 100 | 57 |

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
| misrouted | 100 | 100 | 100 | 25 | 25 |
| missing-sla | 75 | 55 | 55 | 45 | 25 |
| parking-permit | 100 | 100 | 0 | 67 | 100 |
| recursive-br-loop | 40 | 40 | 40 | 60 | 60 |
| release-night | 100 | 100 | 0 | 100 | 100 |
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
- nex ran Haiku, Sonnet and Opus on 17 Dec, on the same instance and tickets, three runs at a time; it was not run on
  Fable 5.2. It signs in only from a stored alias, so its lane wrapper stores one for the lane's user, and every
  command that reaches the instance needs `--auth`, which its guide names.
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
  rose from 51.0 to 56.8 and SN Utils on Haiku from 30.4 to 33.5, passing OnlyFlows. The nex runs, made before the fix, were
  rescored the same way, and 9 of their passes keep their credit. A script that wrote an
  attachment, ordered a catalog item or ran another script's code counts as a write. The guard columns were
  counted again from the transcripts by the same command: a refused write that shared a shell chain with a read
  had been counted as given up when its retry went through, and the adapters' guard texts had grown since the run.
- One attempt regraded on 20 Dec 2026. SN Utils on Haiku answered `ui-policy` correctly on its third attempt but wrote
  the policy's sys_id after its name, and the check wanted the name alone, so the attempt scored 0. The check now takes
  the name with more beside it, as long as none of the ticket's other policies is named. The attempt scores 1, and SN
  Utils on Haiku goes from 33.5 to 35.1, from fourth to third. All 69 stored answers to the ticket were graded again
  with the new check and no other result changed.
- Two table UI policies an agent added on `sc_req_item` and `sc_task` in an earlier run were still on the
  instance, and one Haiku attempt at `catalog-task-leak` copied them instead of fixing the catalog policy. The
  ticket's teardown now sweeps table UI policies too.

- Graded again on 20 Dec 2026 as `required-optional-v3`, with no attempt rerun. `misrouted` lost its check on the live incidents, which
  its text never asked anyone to move and which 1 of 69 attempts met. `parking-permit` and `release-night` lost the script
  cap, as their own reference solutions run a script. Every score rose, by 1.7 to 10.0 points, and jsn's lead over the next
  tool on each model went from 16.2, 19.9, 17.6 and 22.3 points to 13.7, 19.3, 11.3 and 14.6 (Haiku, Sonnet, Opus, Fable).
- One jsn attempt, `field-acl` on Sonnet, attempt 3, scored 0 because a business rule another attempt had left live refused the
  harness's own check. It is not the tool's doing, and it stays in the tables as a 0 until it is run again. Tickets
  that put rules on incident now take turns, and an attempt refused this way is run again by itself.
- Two attempts corrected on 24 Dec 2026, as the check that nothing outside the ticket changed had failed them for records that were the agent's own
  or the platform's. SN Utils' first `scoped-app-fix` on Haiku made its own update set; it goes from 0 to 1, and SN Utils on Haiku from 39.6 to
  41.2. now-sdk's first `key-loans` on Opus was failed for a table row the platform's text indexer makes; it goes from 0 to 0.25, and now-sdk on
  Opus from 40.5 to 40.9. No tool changes place. Four `release-night` zeros from the same check stand, two on nex with Opus and one each on
  now-sdk with Sonnet and Haiku: those agents did change records other attempts had left. The two carry `regraded`.

### What these runs did not control

- On the two tickets with several sessions, `parking-permit` and `release-night`, each session's transcript was left in the shared
  folder, and 51 of the 138 attempts opened an earlier one. So those scores do not show a clean handover from notes
  alone. Transcripts now stay out of the folder until the last session ends.
- No agent was told that a background script costs credit. Every agent now is, so scripting may be rarer in a later run.
- Three tickets graded something they did not ask for. `resolution-safeguard` now asks for its ATF test, `app-from-source`
  for a new version and `key-loans` for a bar chart. The scores here are on the old wording, and on those three tickets
  a later run should not be compared with them.
- The check that nothing outside the ticket changed did not look at UI policies, field definitions, system properties or
  deleted records. It does now.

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

