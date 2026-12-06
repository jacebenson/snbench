# snbench

A benchmark for ServiceNow CLIs, MCP servers, and AI coding agents. Every task seeds isolated records on a real ServiceNow sandbox, lets an agent solve a ticket using only the tool under test, grades the live instance state and behavior, and cleans up afterwards.

- **V2 (`--task-set v2`)**: Realistic end-to-end ServiceNow tickets (`tasks/v2/`) with live behavior probes, update-set/scope standards, and partial-credit grading.
- **V1 (default, `tasks/v1/`)**: The original 48 atomic operation tasks, kept for historical comparison.

---

## Quick Start

Requires **Node 20.12+** and a disposable ServiceNow sandbox (never run against production).

```bash
git clone https://github.com/jacebenson/snbench && cd snbench
cp .env.example .env   # set SNB_INSTANCE, SNB_USER, SNB_PASSWORD (and optional SNB_MODELS)
```

### 1. Run offline self-tests (no instance or LLM needed)
```bash
node --test test/tickets.test.mjs
```

### 2. Sanity-check your live sandbox (`oracle` = 100%, `nop` = 0%)
```bash
set -a; source .env; set +a
node bin/snbench.mjs run --task-set v2 --track oracle --tasks recursive-br-loop
node bin/snbench.mjs run --task-set v2 --track nop    --tasks recursive-br-loop
```

### 3. Benchmark a CLI + Model
```bash
set -a; source .env; set +a

# OpenCode + jsn
node bin/snbench.mjs run \
  --task-set v2 \
  --adapter jsn \
  --agent opencode \
  --model deepseek/deepseek-flash \
  --tasks recursive-br-loop \
  --attempts 1 --timeout 300

# Compare with curl or now-sdk
node bin/snbench.mjs run --task-set v2 --adapter curl    --agent opencode --model deepseek/deepseek-flash --tasks recursive-br-loop
node bin/snbench.mjs run --task-set v2 --adapter now-sdk --agent opencode --model deepseek/deepseek-flash --tasks fluent-app-deploy

# View report
node bin/snbench.mjs report results/<result-file>.json
```

---

## CLI Adapter Setup

Make sure the CLI you are testing is authenticated to the same `SNB_INSTANCE` / `SNB_USER` before running:
- **`curl`**: Uses `SNB_INSTANCE`, `SNB_USER`, `SNB_PASSWORD` directly from `.env`.
- **`jsn`**: `jsn auth login "$SNB_INSTANCE" --basic --make-default` (verify with `jsn auth status`).
- **`now-sdk`**: `now-sdk auth --add "$SNB_INSTANCE"` (verify with `now-sdk auth --list`).

---

## Useful Commands

```bash
# List v2 tasks
node bin/snbench.mjs list --task-set v2

# Resume an interrupted run
node bin/snbench.mjs run --task-set v2 --adapter jsn --resume results/<run>.json

# Clean up records left behind by a killed run (by exact tag)
node bin/snbench.mjs clean --task-set v2 --tag snbabc123
```

---

## Repo Layout & Docs

- `tasks/v2/` — V2 ticket tasks (1 file per task) + `index.mjs`
- `lib/v2-support.mjs`, `lib/v2-fluent.mjs` — Shared grading, update-set, and Fluent helpers
- `tasks/v1/` — Original 48 atomic operation tasks
- `adapters/` — Tool adapters (`jsn`, `curl`, `now-sdk`, `sn`, `snu`, `onlyflows`, `mcp-template`)
- Deep dives: [docs/TICKETS.md](docs/TICKETS.md) · [docs/TASKS.md](docs/TASKS.md) · [docs/OPENCODE.md](docs/OPENCODE.md) · [docs/ADAPTERS.md](docs/ADAPTERS.md) · [docs/RESULTS.md](docs/RESULTS.md)
