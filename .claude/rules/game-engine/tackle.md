# Tackle Logic — Business Rules

## Purpose

Tackle logic determines when a defending player attempts to dispossess the ball carrier, and whether that attempt succeeds.

A tackle is the primary mechanism for **transferring possession from the attacking team to the defending team** through direct physical challenge.

Tackles are controlled, infrequent, and consequential — not a constant pressure mechanic.

---

## When a Tackle is Triggered

A tackle attempt is only possible when:

* the defending player is within **tackle range** of the ball holder
* no global **tackle cooldown** is active

Tackle range is **fixed at 2 yards for all players**. Players are roughly the same physical size — tackle range does not vary by attribute.

---

## Tackle Priority

The tackle decision takes **priority over pressing**.

If a defender is within tackle range, they attempt a tackle rather than continuing to press.

This means a player transitions from pressing behavior to tackle behavior the moment they enter tackle range.

---

## Cooldown System

After any tackle attempt (success or failure), a **global cooldown** is applied.

No further tackle attempts can happen until the cooldown expires.

The cooldown applies across the entire defending team — it is not per-player.

This prevents constant tackle spam and gives the ball carrier breathing room after surviving a challenge.

The same cooldown is shared with the **interception system** — a recent interception attempt delays the next tackle window and vice versa.

---

## Tackle Selection

When multiple defenders are within tackle range simultaneously, only **one** attempts the tackle per cooldown window.

The closest defender to the ball holder gets the attempt.

Other defenders within tackle range hold their position and wait for the next opportunity.

---

## Tackle Outcome

The outcome of a tackle attempt is probabilistic.

Each player has a **tackle chance** (0..1) derived from their tackling attribute.

The tackle chance is further modified by the **positional angle** of the tackler relative to the holder:

* Tackler in front of the attacker → +0.30 bonus
* Tackler to the side → +0.10 bonus
* Tackler chasing from behind → −0.30 penalty

Higher-quality tacklers succeed more often, but positional angle matters significantly.

---

## On Tackle Success

When a tackle succeeds:

* possession transfers immediately to the tackler
* the ball holder loses the ball
* the defending team becomes the attacking team
* **both the tackler and the dispossessed player enter a recovery phase** — they move at reduced speed for a short period

Recovery durations:

* Tackler (winner): `0.3 seconds` at `35% speed` — regaining composure after the challenge
* Holder (loser): `1.5 seconds` at `35% speed` — stumbling after being dispossessed

---

## On Tackle Failure

When a tackle fails:

* the ball holder retains possession
* the tackle cooldown is still applied — the tackler cannot retry immediately
* **the failed tackler enters a recovery phase** — they were off balance from the missed lunge

Recovery:

* Tackler (failed): `1.0 seconds` at `35% speed`

A failed tackle still costs the defending team time and space.

---

## Goalkeeper Tackling

Goalkeepers **never press** and are excluded from the coordinated press system.

However, if a goalkeeper is within tackle range of the ball holder, they **can still attempt a tackle**.

In practice this rarely occurs given the goalkeeper's positioning, but the rule applies consistently.

---

## Relationship to Other Systems

**Pressing:** Pressing moves a defender toward the holder. Tackling is the result of successfully closing distance — it triggers when the presser enters tackle range.

**Interception:** Interceptions use the same cooldown as tackles. Both are physical challenge mechanics. An interception attempt during a pass in flight delays the next tackle window.

**Carry / Dribble:** The carrier's `dribbling` stat reduces the effective tackle chance: `chance = (base + angleMod) * (1 - dribbling * 0.4)`. A fully skilled dribbler reduces tackle success by 40%.

---

## Design Principles

### Tackles should be rare and impactful

The cooldown system ensures tackles are spaced out and feel meaningful rather than constant.

### Only the closest defender gets the attempt

This prevents multiple defenders from simultaneously winning the ball and creates natural 1v1 situations.

### Outcome is attribute-driven but stochastic

A better tackler wins more often, but never guaranteed. Positional angle also matters.

### Fixed tackle range

All players have the same tackle range (2 yards). This reflects physical reality — everyone has roughly the same reach. Only the probability of success scales with the tackling attribute.

### Recovery phase enforces consequence

Both participants are briefly slowed after a tackle. This makes tackles feel physically impactful and prevents the winner from immediately sprinting away.

---

# Tackle Implementation Guide

## Constants (`ActionOutcomes.ts`)

```ts
export const TACKLE_RANGE    = 2.0;  // yards — fixed for all players
export const TACKLE_COOLDOWN = 1.2;  // seconds — global cooldown shared with interception

export const DUEL_TACKLE_WIN_RECOVERY    = 0.3;   // seconds — tackler regains composure
export const DUEL_TACKLE_LOSS_RECOVERY   = 1.5;   // seconds — dispossessed player stumbles
export const DUEL_TACKLE_FAILED_RECOVERY = 1.0;   // seconds — missed lunge, off balance
export const DUEL_RECOVERY_SPEED_FACTOR  = 0.35;  // movement multiplier during recovery
```

## Stat (`TeamLineup.ts`)

```ts
tackleChance: 0.1 + raw.tackling * 0.07  // ~0.17–0.80
```

Only `tackleChance` is derived from attributes. There is no per-player `tackleRange`.

## Player field (`types.ts`)

```ts
recoveryTime: number  // seconds remaining on post-tackle speed debuff
```

Drained each tick: `recoveryTime = Math.max(0, recoveryTime - dt)`

Speed during recovery: `speed * TACKLE_RECOVERY_SPEED_FACTOR`

## Decision (`DecisionTree.ts`)

```ts
import { TACKLE_RANGE } from '@/GameEngine/ActionOutcomes';

if (dist <= TACKLE_RANGE) {
  return { type: 'tackle', targetId: ballHolder.id };
}
```

## Outcome (`ActionOutcomes.ts`)

```ts
export function resolveTackle(tackler: GamePlayer, holder: GamePlayer): TackleResult {
  const base             = tackler.stats.withoutBall.tackleChance;
  const angleMod         = tackleAngleModifier(tackler, holder);  // from PositionalAwareness
  const dribbleReduction = 1 - holder.stats.withBall.dribbling * 0.4;
  const chance           = Math.max(0, Math.min(1, (base + angleMod) * dribbleReduction));
  const success          = Math.random() < chance;
  return { success, chance };
}
```

## Known Gaps

| Gap | Description | Priority |
|---|---|---|
| Foul system | No foul risk on tackle attempts (tackles from behind should risk a foul) | Future |
