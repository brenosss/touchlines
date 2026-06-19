# TouchLines Engine MCP Server

A stdio-based [Model Context Protocol](https://modelcontextprotocol.io) server that
loads a debug snapshot (produced by `TestScreen` → `POST /api/debug/snapshot`) and
exposes engine scoring functions as tools, so an LLM can ask "why did player X
choose Y?" without re-running the game.

## Running

```bash
bun src/mcp/server.ts
# or
bun run mcp
```

The server reads JSON-RPC from stdin and writes responses to stdout — wire it
into any MCP-aware client.

### Claude Code (project-scoped)

Add to `.mcp.json` at the repo root:

```json
{
  "mcpServers": {
    "touchlines-engine": {
      "command": "bun",
      "args": ["run", "mcp"],
      "cwd": "/Users/brenodesouza/Code/FutSim"
    }
  }
}
```

### Claude Desktop

Add to `~/Library/Application Support/Claude/claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "touchlines-engine": {
      "command": "bun",
      "args": ["run", "mcp"],
      "cwd": "/Users/brenodesouza/Code/FutSim"
    }
  }
}
```

## Tools

Every tool takes `snapshotPath` (relative to repo root, or absolute) plus
tool-specific arguments. Responses are JSON-stringified text content.

| Tool                      | Purpose |
|---------------------------|---------|
| `summary`                 | Match time, score, ball holder, full player roster (id/name/team/role/x/y). Always start here. |
| `evaluate_all_passes`     | Score every pass from current ball holder. Sorted by score; flags `open` (≥ MIN_PASS_SCORE). |
| `score_pass`              | Single pass holder → `receiverId` with score and open flag. |
| `evaluate_carry`          | Score the 3 carry lanes (forward / ±30°) for the ball holder. |
| `score_defensive_intent`  | Re-runs `evaluateDefensiveDecision` for `defenderId`. Returns chosen decision + `storedScores` from the snapshot (last `defensiveScores` event). |
| `score_off_ball`          | Re-runs `evaluateOffBall` for any non-holder attacker `playerId`. Returns chosen decision + `storedScores`. |
| `evaluate_shot`           | xG breakdown: distance, openAngle, pressure, xG, shooterEffect, gkEffect, goalChance. Optional `fromX`/`fromY` for hypothetical shot positions. |
| `gk_position_quality`     | How well a GK is on the angle-bisector arc relative to the ball (0..1). |
| `interception_corridors`  | Per-defender interception corridor (yards) sorted by reach. |

## Snapshot format

Snapshots come from `TestScreen` → "Save debug" button. Three relevant fields:

- `rawState` — complete `GameState` (engine consumes this directly).
- `players[].defensiveScores` / `players[].offBallScores` — last debug event
  emitted for each player. Stored separately because `gameBus` events are not
  on `GamePlayer` themselves.
- `timestamp` — ISO timestamp.

## Caveats

- **Re-runs are deterministic at the scoring layer.** None of the queries roll
  outcomes (no `Math.random`), so they're safe to call repeatedly.
- **`evaluateDefensiveDecision` mutates a module-level `_intentCache`.** Each
  call overwrites the entry for that player. This is fine for one-shot
  queries but if you call it on every defender expect the cache to reflect
  the last call's order.
- **`evaluateOffBall` and the carry/pass helpers read team tactic state** via
  `getTeamPassConfig` / `getTeamCarryConfig` etc. The snapshot does NOT save
  these — so the queries use whatever default is currently in process memory.
  Tactics are fixed to `balanced` defaults unless `applyTeamAttackConfig` was
  called previously in the same process.
- **Some fields don't exist in `GameState` proper** (e.g. `state.ball`); the
  ball position is derived from the holder's coords or pass state.
