Below is the **final structured document** for **Defensive Positioning**, following your preferred format:

1. **Imperative Rules (business rules / source of truth)**
2. **Implementation Guide (config + formulas + minimal guidance)**

This defines **how the defensive system behaves**, not the full implementation.

---

# Defensive Positioning — Business Rules

## Purpose

Defensive positioning defines how players without possession organize themselves to **protect space, limit opponent progression, and recover the ball**.

The defensive system prioritizes **team structure and space control** over individual chasing behavior.

Players should generally maintain their role within the defensive block and only step out of structure when tactical conditions justify pressing or tackling.

---

# Defensive Phase

The defensive phase begins when the opponent has possession.

During this phase the team organizes into a **defensive block**.

The defensive block shifts across the field following the ball while maintaining compact spacing between players.

Players prioritize:

* protecting central space
* blocking passing lanes
* delaying opponent progression
* maintaining team structure

---

# Defensive Block Structure

The team maintains a defensive structure derived from the formation.

Each role has a **defensive formation slot** representing its default defensive position.

The defensive block moves as a unit relative to the ball location.

When the opponent moves the ball laterally, the entire defensive structure shifts toward that side of the pitch.

This prevents large gaps and keeps defensive coverage consistent.

---

# Defensive Line Height

The defensive line height determines how high the team positions its defensive structure.

The manager can instruct the team to defend deeper or higher up the field.

A higher defensive line compresses space and increases pressure on the opponent's build-up.

A deeper defensive line protects space behind the defense but allows the opponent more possession.

The defensive line height shifts the base position of the entire defensive block.

---

# Pressing Line

The pressing line defines where the team begins actively applying pressure to the opponent.

When the opponent has possession beyond this line, players may step out of structure to challenge the ball carrier.

If the ball is outside the pressing line, the team prioritizes maintaining shape rather than pressing.

This allows tactical styles such as high pressing, mid-block defending, or low defensive blocks.

---

# Defensive Compactness

Compactness defines how tightly the team maintains its defensive shape.

## Horizontal Compactness

Horizontal compactness determines how narrow the defensive block becomes.

High horizontal compactness concentrates players in central areas, making central progression difficult.

Lower horizontal compactness spreads players wider to defend wide areas.

---

## Vertical Compactness

Vertical compactness determines the distance between defensive and midfield lines.

High vertical compactness keeps lines close together and reduces space between them.

Lower compactness increases the distance between lines and allows more movement between defensive layers.

---

# Defensive Block Shifting

The defensive block should shift laterally and vertically relative to the ball position.

When the ball moves across the field, the entire defensive block slides in that direction.

Players on the weak side move inward toward the center to maintain compactness.

This shifting behavior keeps the team connected and prevents open spaces.

---

# Pressing Behavior

Pressing is controlled and coordinated.

One player becomes the **primary presser**, usually the closest defender to the ball carrier.

Additional nearby players may join the press depending on tactical instructions and situational awareness.

Players that join the press should not attack the same point. Instead they should:

* support pressure
* cut passing lanes
* trap the ball carrier

Players not involved in the press maintain defensive structure and block passing lanes.

---

# Pressing Intensity

Pressing intensity determines how aggressively the team attempts to pressure opponents.

Higher pressing intensity increases the probability that nearby players step out of shape to challenge the ball.

Lower pressing intensity causes players to prioritize structure and delay rather than immediate pressure.

---

# Tackling Aggression

Tackling aggression determines how frequently players attempt tackles when pressing.

Low aggression encourages players to delay the opponent and contain play.

High aggression increases tackle attempts and turnover opportunities but may increase defensive risk.

Pressing and tackling are separate behaviors; a player may press without attempting a tackle.

---

# Defensive Lane Protection

Most defensive players should prioritize **blocking passing lanes** rather than chasing the ball.

Players position themselves between the opponent with the ball and dangerous pass targets.

Blocking passing lanes forces the opponent into lower-value passing options.

Protecting central passing lanes is generally prioritized over wide lanes.

---

# Defensive Role Responsibilities

Each role maintains specific defensive responsibilities.

Center backs protect central areas and maintain the defensive line.

Fullbacks defend wide channels and challenge wide attackers.

Midfielders contest space in midfield and intercept passes.

Wingers support wide defensive coverage and help close passing lanes to fullbacks.

Strikers initiate pressure on opposing defenders and block central passing lanes.

These responsibilities influence defensive positioning and pressing decisions.

---

# Defensive Target Position

Each player continuously computes a defensive target position based on the current game state.

The defensive target position is influenced by:

* the player's defensive formation slot
* the current position of the defensive block
* pressing adjustments
* pass lane protection

Players move toward this target position while maintaining their defensive role.

---

# Defensive Discipline

Maintaining defensive shape is the default behavior.

Players should avoid abandoning structure unless tactical conditions justify pressing.

Defensive discipline ensures that the team remains compact and difficult to break down.

---

# Tactical Identity

Different tactical configurations produce different defensive styles.

High pressing teams apply pressure earlier and maintain a higher defensive line.

Mid-block teams defend around midfield and apply selective pressure.

Low block teams defend deeper and prioritize compact structure.

These tactical instructions should produce visibly different defensive behaviors.

---

# Defensive Positioning Implementation Guide

This section provides **minimal implementation guidance**.

The goal is to show how tactical parameters and spatial calculations influence defensive positioning.

---

# Defensive Configuration

Defensive behavior should be controlled through configurable parameters.

```ts
export const DEFENSE_CONFIG = {
  DEFENSIVE_LINE_HEIGHT: 0.5,
  PRESSING_LINE_HEIGHT: 0.55,

  HORIZONTAL_COMPACTNESS: 0.6,
  VERTICAL_COMPACTNESS: 0.6,

  PRESS_INTENSITY: 0.5,
  TACKLE_AGGRESSION: 0.4,

  BLOCK_SHIFT_WEIGHT: 0.8,
  LANE_BLOCK_WEIGHT: 0.4
};
```

These values should be modified dynamically by tactical instructions.

---

# Defensive Block Center

The defensive block shifts relative to the ball position.

Example concept:

```ts
blockCenterX = ballX - defensiveLineOffset
blockCenterY = ballY
```

The defensive line height determines the value of `defensiveLineOffset`.

---

# Defensive Slot Position

Each role has a defensive formation slot.

Example:

```ts
targetX = roleSlotX + blockCenterX
targetY = roleSlotY + blockCenterY
```

These values are then clamped to the pitch boundaries.

---

# Pressing Decision

Players within a pressing radius may evaluate pressing.

Example concept:

```ts
if distanceToBall < pressRadius:
    evaluatePressOpportunity()
```

The probability of pressing depends on tactical pressing intensity and player attributes.

---

# Press Assignment

The closest defender becomes the primary presser.

Nearby defenders may join the press depending on probability influenced by tactics and player awareness.

Other players maintain structure and block passing lanes.

---

# Lane Blocking

Players not pressing should attempt to block likely passing lanes.

Example concept:

```ts
interceptPoint = projectPointOntoLane(ballPosition, opponentTarget)
```

Players move toward interception points when feasible.

---

# Final Target Position

The final defensive target position combines all influences.

```ts
targetPosition =
    defensiveSlot
  + blockShift
  + pressingAdjustment
  + laneBlockingAdjustment
```

Players move toward this position each simulation tick.

---

# Design Principles

The defensive system should remain:

* tactically configurable
* structurally stable
* spatially aware
* coordinated at the team level

All tuning parameters must remain configurable to allow gameplay balancing without modifying core logic.

---

The **next logical design step** should be **Attacking Positioning**, which will determine:

* support runs
* attacking width
* player spacing
* passing triangles
* chance creation

Attacking positioning will interact strongly with the **carry and passing systems** already defined.
