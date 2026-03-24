# Dribbling System (1v1 — Time Advantage Model)

## 1. Business Rules (Behavior)

### 1.1 What Dribbling Does

* Dribbling does **NOT move the player artificially**
* It creates a **time advantage**

> The winner keeps moving
> The loser is delayed (recovery time)

---

### 1.2 Core Principle

> Dribble outcome = who keeps control of time

* Winner → continues normal movement
* Loser → temporarily unable to act

---

### 1.3 Attempt Decision

* Based on:

  * role
  * position
  * 1v1 + forward blocked

* **Dribbling stat does NOT affect attempts**

---

### 1.4 Resolution Rule

```ts
attacker.dribbling vs defender.tackling
```

* attacker has slight advantage (initiative)

---

### 1.5 Outcomes

| Result        | Effect                                      |
| ------------- | ------------------------------------------- |
| Attacker wins | defender delayed, attacker keeps moving     |
| Defender wins | attacker delayed, defender gains possession |

---

## 2. Minimal Implementation Guide

---

### 2.1 Dribble Resolution

```ts id="3r6j8q"
const attackerScore = attacker.dribbling;
const defenderScore = defender.tackling * 0.85;

const winProb =
  attackerScore / (attackerScore + defenderScore);
```

---

### 2.2 Resolve

```ts id="7s2k1x"
if (Math.random() < winProb) {
  attackerWins(attacker, defender);
} else {
  defenderWins(attacker, defender);
}
```

---

### 2.3 Outcome Handling (Key Change)

#### Attacker Wins

```ts id="k4d2pz"
defender.recoveryTime = DUEL_RECOVERY_TIME;
```

* attacker:

  * keeps velocity
  * continues forward naturally

---

#### Defender Wins

```ts id="m8v1qn"
attacker.recoveryTime = DUEL_RECOVERY_TIME;
defender.gainPossession();
```

---

## 3. Recovery Time (Core Mechanic)

### 3.1 Definition

* During `recoveryTime`:

  * player cannot:

    * move
    * tackle
    * make decisions

---

### 3.2 Constant

```ts id="h9q2wd"
DUEL_RECOVERY_TIME = 0.4 // seconds (tune later)
```

---

### 3.3 Why This Works

* No artificial jumps
* Uses your existing movement system
* Creates natural separation between players

---

## 4. Integration with Movement

Your current loop likely has:

```ts
if (player.recoveryTime > 0)
  player.recoveryTime -= deltaTime
```

And:

```ts
if (player.recoveryTime > 0)
  skip movement/decisions
```

That is enough.

---

## 5. Tackle System Integration

Keep your existing system, but apply:

```ts id="x2v9jm"
dribbleReduction = 1 - attacker.dribbling / 25
finalTackleChance = baseTackleChance * dribbleReduction
```

---

## 6. What Changes From Before

❌ Remove:

```ts
attacker.x += FORWARD_STEP
```

✅ Replace with:

```ts
loser.recoveryTime = DUEL_RECOVERY_TIME
```

---

## 7. Expected Behavior

* Winning a dribble:

  * creates space naturally
  * attacker “runs past” because defender is frozen

* Losing a dribble:

  * feels like being dispossessed

---

## 8. Future Extensions (Do NOT implement now)

* recoveryTime based on:

  * balance
  * strength
* different duel intensities
* partial wins (smaller delays)

---

## Bottom Line

* Dribble = **1v1 resolution**
* Result = **time advantage**
* No forced movement
* Clean, stable, and easy to tune

---

This aligns very well with your engine — minimal change, high impact.
