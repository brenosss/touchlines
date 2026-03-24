Below is in the format you’ve been using.

---

# Shot System (xG-Based)

## 1. Business Rules (Behavior)

### 1.1 Shot Quality (xG)

* Every shot has a **base probability (xG)**.

* xG represents only:

  * distance to goal
  * shooting angle
  * defensive pressure

* xG must **NOT include**:

  * shooter attributes
  * goalkeeper attributes

---

### 1.2 Shot Outcome

* Final outcome is determined by **execution layer**:

> goalChance = xG × shooterEffect × gkEffect

* This separates:

  * **chance quality** (xG)
  * **execution quality** (player vs GK)

---

### 1.3 Shooter Effect

* Represents finishing ability under pressure.
* Higher finishing → better conversion of same xG.

---

### 1.4 Goalkeeper Effect

GK performance is split into three responsibilities:

* **Positioning**

  * Being in the correct place before the shot arrives
  * Always active

* **Reflex**

  * Reacting to close-range shots
  * Stronger influence at short distance

* **Diving**

  * Reaching shots far from current position
  * Stronger influence at long distance

---

### 1.5 Distance Influence on GK

* Close shots:

  * reflex is dominant

* Far shots:

  * diving is dominant

* positioning is always applied

---

### 1.6 Final Resolution

* A random roll is made using `goalChance`
* If success → goal
* Otherwise → save

---

### 1.7 Statistics (Important)

Track separately:

* `xG`
* `goals`

This enables:

* Player performance:

  * `goals - xG`

* GK performance:

  * `xG conceded - goals conceded`

---

## 2. Minimal Implementation Guide

### 2.1 Shot State

Add xG to shot:

```ts
interface ShotState {
  shooterId: number;
  fromX: number; fromY: number;
  toX: number;   toY: number;
  t: number;
  xg: number;
}
```

---

### 2.2 xG Calculation

```ts
function computeXG(ctx): number {
  const distFactor = Math.exp(-ctx.dist / 18);

  const angleFactor =
    clamp(ctx.openAngle / MAX_ANGLE, 0.2, 1);

  const pressureFactor =
    clamp(1 - ctx.pressure * 0.2, 0.5, 1);

  return clamp(distFactor * angleFactor * pressureFactor, 0, 0.6);
}
```

---

### 2.3 Shot Start

```ts
const xg = computeXG(context);

state.shot = {
  shooterId,
  fromX, fromY,
  toX, toY,
  t: 0,
  xg
};
```

---

### 2.4 Shooter Effect

```ts
function computeShooterEffect(player): number {
  const val =
    (player.finishing * 0.7 +
     player.composure * 0.3) / 10;

  return clamp(val, 0.7, 1.3);
}
```

---

### 2.5 GK Effect

```ts
function computeGKEffect(gk, dist): number {
  const closeWeight = clamp(1 - dist / 20, 0, 1);
  const farWeight   = 1 - closeWeight;

  const gkSkill =
    gk.positioning * 0.5 +
    gk.reflex      * closeWeight * 0.3 +
    gk.diving      * farWeight   * 0.2;

  const penalty = 1 - (gkSkill / 20);

  return clamp(penalty, 0.4, 0.9);
}
```

---

### 2.6 Final Resolution

Replace current save logic:

```ts
const shooterEffect = computeShooterEffect(shooter);
const gkEffect      = computeGKEffect(gk, distToGoal);

const goalChance =
  shot.xg *
  shooterEffect *
  gkEffect;

const isGoal =
  Math.random() < goalChance;
```

---

### 2.7 Remove Old Logic

Remove:

* `GK_SAVE_RANGE`
* distance-based save chance
* “in posts → save roll” split logic

Keep:

* post check (still needed for off-target)

---

### 2.8 Events (Extend)

```ts
gameBus.emit('shot', {
  player: shooter.id,
  xg: shot.xg
});
```

---

### 2.9 Constants

```ts
MAX_XG = 0.6

GK_DISTANCE_SCALE = 20

SHOOTER_MIN = 0.7
SHOOTER_MAX = 1.3

GK_MIN = 0.4
GK_MAX = 0.9
```

---

## 3. Expected Result

* Close central shots → naturally high probability
* Long shots → still possible, but low xG
* Good finishers outperform xG
* Good GKs reduce conversion

---

## 4. What This Solves

* Removes artificial “shoot range”
* Gives realistic scoring distribution
* Enables meaningful player stats
* Clean separation of systems

---

If you want next step, we formalize:
**rebounds + deflections**, which will plug directly into this model without changing it.
