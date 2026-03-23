Below is the **Lane Gravity document** in the same format you have been using.

This version is intentionally **simple and controlled**, so it improves defensive realism without introducing too much complexity early in the engine.

---

# Lane Gravity — Business Rules

## Purpose

Lane gravity improves defensive positioning by encouraging defenders to slightly adjust their positions toward **dangerous passing lanes**.

Instead of reacting only to the ball, defenders anticipate possible passes and position themselves between the ball carrier and potential receivers.

This behavior helps defenders naturally block passing options and reduce opponent progression.

Lane gravity introduces small directional adjustments while preserving the overall defensive structure.

---

# Defensive Awareness

Defenders continuously evaluate potential passing connections between the ball carrier and nearby attacking players.

These connections represent **passing lanes** that could lead to dangerous attacking progression.

Defenders should position themselves to reduce the effectiveness of these lanes.

This anticipation improves interception opportunities and defensive compactness.

---

# Lane Identification

When the opponent has possession, the engine identifies potential passing lanes between:

* the ball carrier
* nearby attacking players

These lanes represent the most likely attacking options.

The system does not need to evaluate all players on the pitch. Only nearby attackers or those positioned in threatening areas are considered.

---

# Defensive Adjustment

Defenders not currently pressing the ball should slightly adjust their position toward nearby passing lanes.

This adjustment moves the defender closer to the line connecting the ball carrier and the potential receiver.

The movement remains small and controlled so that defenders do not abandon their formation responsibilities.

---

# Lane Blocking

The goal of lane gravity is not to fully intercept passes immediately.

Instead defenders aim to **occupy positions that reduce the quality of the passing lane**.

By standing between the passer and receiver, defenders force attackers to choose less favorable passing options.

---

# Defensive Priority

Defenders should prioritize blocking lanes that threaten:

* central progression
* attackers positioned between defensive lines
* players closest to goal

Wide passing lanes may be considered less dangerous depending on tactical instructions.

---

# Pressing Interaction

Lane gravity applies only to defenders who are **not currently pressing the ball carrier**.

The primary presser challenges the ball directly.

Other defenders maintain shape and block potential passing outlets.

This coordination prevents defensive swarming and preserves team structure.

---

# Positional Stability

Lane gravity must not override formation structure.

Defenders remain anchored to their defensive roles and should not move excessively far from their assigned zones.

Lane gravity should influence positioning subtly rather than dominate it.

---

# Tactical Influence

Tactical instructions may adjust the strength of lane gravity.

Teams with strong defensive discipline emphasize lane blocking more heavily.

High pressing teams may reduce lane gravity in favor of more aggressive ball pressure.

---

# Relationship to Other Systems

Lane gravity interacts with several other gameplay systems.

Defensive positioning determines the baseline formation structure.

Pressing behavior determines which defender directly challenges the ball.

Passing systems determine the available attacking lanes.

Lane gravity connects these systems by guiding defenders toward positions that disrupt passing options.

---

# Lane Gravity Implementation Guide

This section provides minimal technical guidance for integrating lane gravity into the positioning system.

---

# Configuration

```ts
export const LANE_GRAVITY_CONFIG = {
  LANE_GRAVITY_WEIGHT: 0.4,
  MAX_LANE_INFLUENCE_DISTANCE: 12
};
```

These values should remain moderate so lane gravity complements formation positioning rather than replacing it.

---

# Lane Calculation

When the opponent has the ball, determine potential passing lanes between the ball carrier and nearby attackers.

Example concept:

```ts
for each opponent near attacking areas
  create lane(ballCarrier, opponent)
```

Each lane represents a line segment connecting the ball carrier and the receiver.

---

# Closest Lane Point

For each defender, determine the closest point on the lane relative to the defender.

Example concept:

```ts
lanePoint = closestPointOnLine(ballCarrier, receiver, defender)
```

This point represents where the defender would best position themselves to block the lane.

---

# Lane Influence

Compute a small adjustment toward the lane point.

Example concept:

```ts
laneDirection = normalize(lanePoint - defenderPosition)
laneAdjustment = laneDirection * LANE_GRAVITY_WEIGHT
```

---

# Distance Constraint

Lane gravity should only apply when the defender is reasonably close to the lane.

Example concept:

```ts
if distance(defenderPosition, lanePoint) < MAX_LANE_INFLUENCE_DISTANCE
    apply laneAdjustment
```

This prevents defenders from abandoning their zones to chase distant lanes.

---

# Final Target Position

The defender's final target position combines formation structure and lane gravity.

Example concept:

```ts
targetPosition =
    defensiveSlot
  + blockShift
  + laneAdjustment
```

Players then move toward this target during the simulation tick.

---

# Design Principles

Lane gravity should remain:

* subtle
* formation-respecting
* tactically adjustable
* computationally simple

The system should improve defensive intelligence without introducing complex predictive behavior.

Lane gravity complements defensive positioning by allowing defenders to naturally block passing lanes and disrupt attacking play.
