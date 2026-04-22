# scripts/

Long-running or one-off scripts. Run with `bun scripts/<name>.ts`.

---

## Current scripts

| Script | Purpose | Status |
|---|---|---|
| `formation-balance.ts` | Runs N matches for each formation pair (currently 4-3-3 / 4-4-2 / 3-5-2). Spawns one child per pair via `Bun.spawn()`, sequential. | **INTERMITTENT HANG** — see below |
| `formation-balance-child.ts` | Spawned by the parent. Runs N matches for a single pair, prints JSON on stdout. | Works standalone for ≤100 matches |
| `_bench.ts` | Quick per-match timing benchmark. `bun scripts/_bench.ts [matches]` | Working (~42 ms/match) |
| `testSim.ts` | Sanity check: loads a real save's squads, runs one match, prints result. | Working |
| `migrateSquadFinances.ts` | One-off save migration. | Working |

---

## The formation-balance hang

### The goal

```
bun scripts/formation-balance.ts --matches 200 --out results.json --pretty
```

Three children, 200 matches each, ~600 matches total. Expected runtime: ~30 s.

### What happens

The parent spawns child #1 (4-3-3 vs 4-4-2). Sometimes it finishes in ~9 s. Sometimes it stalls mid-run with the child process consuming 100% CPU and never producing another `[n/200]` progress line. Observed stall points so far: `[75/200]`, `[125/200]`.

- The stalled child does NOT throw.
- The deadlock detector inside `SimulateMatch.ts` (STUCK_TICK_LIMIT=500, MAX_TICKS=50_000) does NOT fire.
- The parent's timeout watchdog fires after 2 min and kills the child — but results for that pair are lost.

### What has been tried and what it ruled out

| # | Hypothesis | Tool used | Outcome |
|---|---|---|---|
| 1 | Deadlock in `tickState` where matchTime stops advancing | Added STUCK_TICK_LIMIT + full-state JSON dump to `SimulateMatch.ts` | Caught one real deadlock — see #2 |
| 2 | AI sub queue exploding because `shouldCheckAiSubs` re-multiplied `dt` by TIME_SCALE | Fixed in `AiSubstitution.ts`, verified with hunt | **FIXED** — no more state-freeze deadlocks |
| 3 | Zombie processes from earlier aborted runs starving CPU | `ps aux \| grep bun`, `kill -9` | Ruled out — hang reproduced with no zombies running |
| 4 | `simulateMatch` call itself throwing | try/catch around the call site | Not throwing |
| 5 | Something slowing down exponentially over many matches (leak) | `_bench.ts` run of 100 matches | No slowdown — first match 98 ms, 100th match 42 ms |
| 6 | `Statistics.notify()` emitting `statsUpdated` with `Object.fromEntries(store)` on every stat increment | `grep statsUpdated` — only listener is `StatsPanel.tsx` (UI, not loaded in headless) | Wasteful but not the cause |

### What is still UNKNOWN

- Whether the hang is a slow path (exponentially degraded match, still running) or a true loop (tick keeps firing but `matchTime` advancing microscopically so STUCK_TICK_LIMIT never trips).
- Whether it reproduces deterministically (so far all reproductions have been intermittent).
- Why 100 matches via `_bench.ts` runs cleanly but 200 in a child sometimes hangs past the 125 mark.

### The plan from here

Land **one** diagnostic patch into `SimulateMatch.ts` itself (no new script): a per-match wall-clock timeout (e.g. 2 s) that, when tripped, dumps the full state (existing `writeFullDeadlockDump`) and throws. This converts an intermittent silent hang into a reproducible, captured failure — we can then read the dump and see exactly what's pathological.

The existing STUCK_TICK_LIMIT only catches state-freeze; the wall-clock timeout catches slow-motion hangs.

---

## Do NOT re-add

Deleted during cleanup — these were diagnostic scaffolding that duplicated each other and made the folder unreadable:

- `sim-hang-hunt.ts`
- `sim-child-minimal.ts`
- `sim-child-exact.ts`
- `sim-profile.ts`
- `sim-profile-node.ts`
- `sim-tick-probe.ts`
- `sim-wrapper-probe.ts`
- `worker-probe.ts`

If diagnostics are needed again, add them to `SimulateMatch.ts` (gated by an env var) rather than creating a new script.
