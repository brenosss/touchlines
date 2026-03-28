# Defensive Positioning — Current Implementation

## Files

| File | Role |
|------|------|
| `Domain/DefensivePositioning.ts` | `computeDefensivePosition()` + `assignMarkTargets()` |
| `Configs/DefenseConfig.ts` | Per-team weights; `applyTeamTacticsConfig()` |
| `Domain/DecisionTree.ts` | Press/tackle decisions (rank-based coordinated press) |
| `Domain/gameState.ts` | Calls positioning; executes movement |

---

## Entry Point

`computeDefensivePosition(player, ballPos, allPlayers, formation, ballHolderId, playerDecision, markTargetId)`

Called from `computeTargetPosition()` in `Positioning.ts` when the player's team does not have the ball.
Returns `{ x, y }` — hard-clamped to `player.bounds` before returning.

Mark assignments are pre-computed once per tick via `assignMarkTargets(allPlayers, defendingTeam)` in `gameState.ts` and passed in as a `Map<defenderId, opponentId>`.

---

## Stage 1 — X: Ball-Relative Depth Tracking

Instead of a static formation slot, the block tracks the ball on X and sits a configurable depth behind it.

```ts
const depthOffset = (1.0 - cfg.DEFENSIVE_LINE_HEIGHT) * DEPTH_OFFSET_RANGE + DEPTH_OFFSET_BASE;
const ballLineX   = ballPos.x - player.attackDir * depthOffset;
rawX += (ballLineX - rawX) * X_TRACK_WEIGHT * player.ballSupportScale;
```

| Constant | Value | Meaning |
|---|---|---|
| `DEPTH_OFFSET_BASE` | 10 yds | Minimum depth behind ball (highest line) |
| `DEPTH_OFFSET_RANGE` | 40 yds | Extra depth range from high to deep |
| `X_TRACK_WEIGHT` | 0.6 | 60% ball-relative, 40% formation anchor |

`player.ballSupportScale` is set at lineup creation per role — CBs have low scale (hold depth), CMs/STs have higher (compress aggressively toward the ball).

Effective depth behind ball by tactic:

| `defensive_line` | DLH | Depth behind ball |
|---|---|---|
| `deep`   | 0.40 | ≈ 34 yds |
| `normal` | 0.60 | ≈ 26 yds |
| `high`   | 0.75 | ≈ 20 yds |

GK is excluded from depth tracking.

---

## Stage 2 — Y: Lateral Block Shift

The shape slides laterally toward the ball's Y position.

```ts
const blockShiftY = (ballPos.y - base.y) * ballSupportScale * cfg.BLOCK_SHIFT_WEIGHT * 0.15;
rawY = base.y + blockShiftY;
```

---

## Stage 3 — Y: Horizontal Compactness

Squeezes all defenders toward pitch center Y (37 yards).

```ts
rawY += (PITCH_CENTER_Y - rawY) * cfg.HORIZONTAL_COMPACTNESS * 0.12;
```

Wide tactic → low compactness (spread out), narrow → high compactness (central).

---

## Stage 4 — X: Lane Blocking

Nudges defenders toward the corridor between the ball and their own goal — a basic central passing-lane cover.

```ts
const laneTarget = ownGoalX + ballSide * 0.7;
rawX += (laneTarget - rawX) * cfg.LANE_BLOCK_WEIGHT * 0.15;
```

This is the implementation of what was previously described as "lane gravity".

---

## Stage 5 — Threat-Based Marking

Activated for all non-pressing, non-tackling defenders that have a mark assignment.

**Assignment** — `assignMarkTargets()`: greedy 1:1 by `distance² + |slotIndex difference| * 5` (CBs naturally pair with STs, FBs with wingers, CMs with CMs). At most one defender per opponent.

**Threat** — scales by how close the marked opponent is to the defender's own goal:

```ts
const threat = Math.max(0, 1 - distFromOwnGoal / cfg.THREAT_HORIZON);
// THREAT_HORIZON = 100 yds
// opponent near own goal → threat ≈ 1.0
// opponent near midfield → threat ≈ 0.5
```

**Positioning** — blends two behaviours by threat level:

```ts
const laneT   = MARK_LANE_T_FAR + (MARK_LANE_T_CLOSE - MARK_LANE_T_FAR) * threat;
const laneX   = ballHolder.x + (markTarget.x - ballHolder.x) * laneT;
const laneY   = ballHolder.y + (markTarget.y - ballHolder.y) * laneT;
const targetX = markTarget.x + (laneX - markTarget.x) * threat;
const targetY = markTarget.y + (laneY - markTarget.y) * threat;
const pull    = MARK_PULL_MIN + (MARK_PULL_MAX - MARK_PULL_MIN) * threat;
rawX += (targetX - rawX) * pull;
rawY += (targetY - rawY) * pull;
```

Low threat → weak pull toward the mark (stay aware, keep shape).
High threat → strong pull onto the ball→mark passing lane (cut the pass).

| Constant | Value | Meaning |
|---|---|---|
| `MARK_PULL_MAX` | 0.90 | Pull strength when opponent is near goal |
| `MARK_PULL_MIN` | 0.30 | Pull strength when opponent is far |
| `MARK_LANE_T_CLOSE` | 0.75 | Position on ball→mark line at high threat |
| `MARK_LANE_T_FAR` | 0.30 | Position on ball→mark line at low threat |
| `THREAT_HORIZON` | 100 yds | Distance at which threat reaches 0 |

Marking is suppressed when `playerDecision === 'press'` or `'tackle'`.

---

## Pressing Decisions (DecisionTree.ts)

### Decision Priority (defensive player without ball)

```
dist ≤ TACKLE_RANGE (2.0 yds)           → tackle
rank === 0 AND dist ≤ pressRange + bonus → press  (primary presser)
rank === 1 AND dist ≤ 20×INTENSITY + ... → press  (secondary presser)
else                                     → idle   (Positioning.ts handles movement)
```

GK always returns `idle` (never presses).

### Coordinated Rank Assignment

All teammates sorted by distance to ball holder. `rank 0` = closest.

```ts
const accelBonus     = wb.acceleration * cfg.PRESS_ACCEL_RANGE_BONUS;  // up to +5 yds
// Primary
rank === 0 && dist <= wb.pressRange + accelBonus           → press
// Secondary
rank === 1 && dist <= 20 * cfg.PRESS_INTENSITY + accelBonus * 0.5  → press
```

Rank 2+ maintain defensive structure via `computeDefensivePosition`.

### Commit Ticks

`press: 8` ticks — prevents the presser abandoning pursuit each re-evaluation.

---

## DefenseConfig — Defaults and Tactic Mappings

### Defaults

| Key | Default | Meaning |
|---|---|---|
| `DEFENSIVE_LINE_HEIGHT` | 0.50 | 0 = deep, 1 = high line |
| `PRESSING_LINE_HEIGHT` | 0.55 | Configured but not yet used in movement |
| `HORIZONTAL_COMPACTNESS` | 0.60 | Y squeeze toward center |
| `PRESS_INTENSITY` | 0.50 | Secondary press range multiplier |
| `PRESS_ACCEL_RANGE_BONUS` | 5 yds | Max extra press reach from acceleration |
| `PRESS_ACCEL_SPEED_BOOST` | 1.0 yds/s | Speed added when actively pressing |
| `TACKLE_AGGRESSION` | 0.40 | Configured but not yet used in decisions |
| `BLOCK_SHIFT_WEIGHT` | 0.80 | Lateral block-follows-ball strength |
| `LANE_BLOCK_WEIGHT` | 0.40 | X nudge toward ball-goal corridor |
| `MARK_PULL_MAX` | 0.90 | |
| `MARK_PULL_MIN` | 0.30 | |
| `MARK_LANE_T_CLOSE` | 0.75 | |
| `MARK_LANE_T_FAR` | 0.30 | |
| `THREAT_HORIZON` | 100 yds | |

### Tactic → Config Mappings

**`pressing_style`:**

| Style | PRESSING_LINE_HEIGHT | PRESS_INTENSITY | TACKLE_AGGRESSION |
|---|---|---|---|
| `low_block` | 0.28 | 0.20 | 0.25 |
| `mid_block` | 0.55 | 0.50 | 0.40 |
| `high_press` | 0.80 | 0.85 | 0.65 |

**`defensive_line`:**

| Line | DEFENSIVE_LINE_HEIGHT |
|---|---|
| `deep` | 0.40 |
| `normal` | 0.60 |
| `high` | 0.75 |

**`width`:**

| Width | HORIZONTAL_COMPACTNESS | BLOCK_SHIFT_WEIGHT |
|---|---|---|
| `narrow` | 0.80 | 0.70 |
| `normal` | 0.60 | 0.80 |
| `wide` | 0.30 | 0.90 |

---

## What Is Not Yet Score-Based

The system is **positional/heuristic only** — no decision scores exist for defensive behavior:

- Pressing is triggered purely by rank + range check, not urgency score
- Mark assignment is greedy distance + slot affinity, not quality score
- `TACKLE_AGGRESSION` is configured but unused in decision logic
- `PRESSING_LINE_HEIGHT` is configured but unused in movement

The next iteration should introduce a score-based defensive decision system similar to off-ball attacking (`selectOffBallIntent` / `scoreOffBallTarget`), covering: press urgency, mark priority, and lane-cut aggressiveness.
