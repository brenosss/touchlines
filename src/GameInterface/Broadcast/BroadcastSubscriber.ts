/**
 * BroadcastSubscriber — translates game-bus events into natural-language commentary
 * (one line at a time for the ticker). UI layer: listens to the same bus as the engine.
 *
 * Side-effect import to activate:
 *   import '@/GameInterface/BroadcastSubscriber';
 *
 * ── Commentary voice (keep consistent) ─────────────────────────────────────
 * Never state raw engine numbers in the ticker: no yard distances, no xG,
 * no percentages. The audience gets plain football language only — short or
 * long, close or from distance, safe or dangerous, speculative or a real chance.
 * You may use thresholds in code to branch copy; do not print those values.
 * Match scorelines (e.g. 1–0) are fine when narrating goals.
 */

import { gameBus } from '@/GameEngine/Infrastructure/EventBus';
import { setBroadcastLine } from '@/GameInterface/Broadcast/BroadcastLog';
import { PITCH_LENGTH } from '@/GameEngine/Domain/pitch';
import type { GamePlayer, GameState } from '@/GameEngine/types';

/** Distance from shooter to the goal they attack — for internal wording only, never shown. */
function yardsToGoal(shooter: GamePlayer): number {
  const goalX = shooter.attackDir === 1 ? PITCH_LENGTH : 0;
  return Math.abs(goalX - shooter.x);
}

/** Pass length — internal only (see file header: no numbers on air). */
function isLongPass(distanceYds: number): boolean {
  return distanceYds >= 28;
}

/** How threatening the chance sounds — driven by xG internally, never quoted. */
function chanceTone(xg: number): 'golden' | 'dangerous' | 'halfChance' | 'speculative' {
  if (xg >= 0.28) return 'golden';
  if (xg >= 0.14) return 'dangerous';
  if (xg >= 0.07) return 'halfChance';
  return 'speculative';
}

/** Where the shot comes from — words only. */
function rangeTone(shooter: GamePlayer): 'closeIn' | 'edge' | 'distance' {
  const d = yardsToGoal(shooter);
  if (d <= 20) return 'closeIn';
  if (d <= 45) return 'edge';
  return 'distance';
}

/** Random line from a list — keeps commentary from feeling repetitive. */
function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]!;
}

let lastState: GameState | null = null;

function pl(id: number) {
  return lastState?.players.find(p => p.id === id);
}

function teamLabel(team: 'A' | 'B'): string {
  return team === 'A' ? 'Team A' : 'Team B';
}

/** Clears when any new line is shown; pass-complete schedules a follow-up if nothing else fires. */
let possessionStaleTimer: ReturnType<typeof setTimeout> | null = null;
const POSSESSION_STALE_MS = 2_500;

/**
 * Post-goal kickOff fires in the same tick as goalScored — defer restart copy so the goal line stays visible.
 * ~2s matches the engine's post-goal freeze (kickoffCountdown); a bit extra so readers catch the score.
 */
const AFTER_GOAL_KICKOFF_BROADCAST_DELAY_MS = 2_800;
let kickoffAfterGoalTimer: ReturnType<typeof setTimeout> | null = null;

function clearKickoffAfterGoalTimer(): void {
  if (kickoffAfterGoalTimer !== null) {
    clearTimeout(kickoffAfterGoalTimer);
    kickoffAfterGoalTimer = null;
  }
}

function broadcastLine(line: string): void {
  clearKickoffAfterGoalTimer();
  if (possessionStaleTimer !== null) {
    clearTimeout(possessionStaleTimer);
    possessionStaleTimer = null;
  }
  setBroadcastLine(line);
}

function schedulePossessionStale(name: string): void {
  if (possessionStaleTimer !== null) {
    clearTimeout(possessionStaleTimer);
    possessionStaleTimer = null;
  }
  possessionStaleTimer = setTimeout(() => {
    possessionStaleTimer = null;
    broadcastLine(pick([
      `${name} still has it under control.`,
      `${name} keeps it under control.`,
      `${name} is taking his time — still on the ball.`,
      `Still with ${name} — composed in possession.`,
    ]));
  }, POSSESSION_STALE_MS);
}

gameBus.on('stateChanged', s => { lastState = s; });

gameBus.on('kickOff', e => {
  const side = teamLabel(e.team);
  if (e.phase === 'firstHalf') {
    broadcastLine(pick([
      `We're underway — ${side} kick off the first half.`,
      `We are live — ${side} get us started from the centre.`,
      `Here we go — ${side} with the opening kickoff.`,
      `The referee's whistle — ${side} to begin the match.`,
    ]));
  } else if (e.phase === 'secondHalf') {
    broadcastLine(pick([
      `The second half is live — ${side} restart from the centre.`,
      `Back underway — ${side} with the kickoff.`,
      `Players are out for the second period — ${side} to put the ball in play.`,
      `Second half begins — ${side} from the middle.`,
    ]));
  } else {
    // afterGoal: emitted immediately after goalScored — delay so goal ticker isn't overwritten.
    clearKickoffAfterGoalTimer();
    kickoffAfterGoalTimer = setTimeout(() => {
      kickoffAfterGoalTimer = null;
      broadcastLine(pick([
        `${side} to restart from the centre spot.`,
        `${side} will take it from the centre circle.`,
        `Play resumes — ${side} with the restart.`,
        `The goal stands — ${side} kick off again.`,
      ]));
    }, AFTER_GOAL_KICKOFF_BROADCAST_DELAY_MS);
  }
});

gameBus.on('passAttempted', e => {
  const passer   = pl(e.player);
  const receiver = pl(e.toId);
  const distance = e.distance;
  const a = passer?.name ?? String(e.player);
  const b = receiver?.name ?? String(e.toId);
  if (isLongPass(distance)) {
    broadcastLine(pick([
      `Long ball from ${a} toward ${b}.`,
      `${a} goes long — looking for ${b}.`,
      `${a} lifts it — ${b} the target.`,
      `A big switch from ${a} to ${b}.`,
    ]));
  } else {
    broadcastLine(pick([
      `Great pass from ${a} to ${b}.`,
      `${a} slides it through to ${b}.`,
      `${a} finds ${b} with a neat ball.`,
      `${a} picks out ${b}.`,
      `${a} to ${b} — tidy build-up.`,
    ]));
  }
});

gameBus.on('passCompleted', e => {
  const receiver = pl(e.toId);
  const name = receiver?.name ?? String(e.toId);
  broadcastLine(pick([
    `${name} takes possession.`,
    `${name} brings it under control.`,
    `${name} collects it cleanly.`,
    `The ball sits with ${name}.`,
    `${name} is on it.`,
  ]));
  schedulePossessionStale(name);
});

gameBus.on('passFailed', e => {
  const passer = pl(e.player);
  const name = passer?.name ?? String(e.player);
  broadcastLine(pick([
    `${name}'s pass is intercepted.`,
    `Cut out — that was ${name}'s ball.`,
    `${name} picked off in transit.`,
    `The through-ball from ${name} won't reach its man.`,
  ]));
});

gameBus.on('shot', e => {
  const shooter = pl(e.player);
  const name = shooter?.name ?? String(e.player);
  const threat = chanceTone(e.xg);
  const where = shooter ? rangeTone(shooter) : 'edge';

  const byRange: Record<'closeIn' | 'edge' | 'distance', readonly string[]> = {
    closeIn: [
      threat === 'golden' || threat === 'dangerous'
        ? `${name} strikes from close in — the keeper's scrambling!`
        : `${name} shoots from close quarters.`,
      `Snap shot from ${name} — ${threat === 'speculative' ? 'snatched at' : 'right in the thick of it'}.`,
      `${name} with a strike from in tight.`,
    ],
    edge: [
      `${name} lets fly from the edge of the area.`,
      threat === 'golden'
        ? `Strike from ${name} — a real chance.`
        : threat === 'speculative'
          ? `${name} goes for goal — ambitious.`
          : `Strike from ${name} — the keeper can't switch off.`,
      `${name} opens up from the edge.`,
    ],
    distance: [
      threat === 'speculative' || threat === 'halfChance'
        ? `${name} tries his luck from long range.`
        : `${name} from distance — dangerous-looking.`,
      `Effort from ${name} — ${threat === 'halfChance' || threat === 'speculative' ? 'comfortable for the keeper' : 'trouble for the keeper'}.`,
      `${name} from way out — ${threat === 'golden' ? 'unexpected venom' : 'looping toward goal'}.`,
    ],
  };

  broadcastLine(pick(byRange[where]));
});

gameBus.on('shotResolved', e => {
  const shooter = pl(e.player);
  const name = shooter?.name ?? String(e.player);
  if (!e.inPosts) {
    broadcastLine(pick([
      `${name} puts it wide.`,
      `Wide of the post — ${name}.`,
      `${name} drags it past the upright.`,
      `That won't trouble the keeper — ${name} off target.`,
    ]));
    return;
  }
  if (e.isGoal) return; // goalScored handles goal copy (scoreline + team).

  broadcastLine(pick([
    `What a save! ${name} denied.`,
    `The keeper stands tall — ${name} frustrated.`,
    `Brilliant stop — ${name} kept out.`,
    `Denied! ${name} can't beat the keeper.`,
  ]));
});

gameBus.on('goalScored', e => {
  const scorer = pl(e.scorerId);
  const name = scorer?.name ?? String(e.scorerId);
  const t = teamLabel(e.team);
  broadcastLine(pick([
    `GOAL! ${name} for ${t}. ${e.score.A}–${e.score.B}.`,
    `${name} scores! ${t} lead ${e.score.A}–${e.score.B}.`,
    `They've got one! ${name} — ${e.score.A}–${e.score.B}.`,
    `That's a goal — ${name} makes it ${e.score.A}–${e.score.B}.`,
  ]));
});

gameBus.on('tackle', e => {
  const tackler = pl(e.player);
  const target  = pl(e.targetId);
  const t = tackler?.name ?? String(e.player);
  const u = target?.name ?? String(e.targetId);
  if (e.success) {
    broadcastLine(pick([
      `${t} wins the ball off ${u}.`,
      `${t} comes away with it against ${u}.`,
      `Strong challenge — ${t} robs ${u}.`,
      `${t} dispossesses ${u}.`,
    ]));
  } else {
    broadcastLine(pick([
      `${t} goes in but ${u} stays on the ball.`,
      `${u} rides the challenge from ${t}.`,
      `${t} can't get there — ${u} still in possession.`,
      `${u} shields it well from ${t}.`,
    ]));
  }
});

gameBus.on('interception', e => {
  const interceptor = pl(e.player);
  const name = interceptor?.name ?? String(e.player);
  if (e.success) {
    broadcastLine(pick([
      `${name} reads it and intercepts.`,
      `${name} steps in to nick the ball.`,
      `Intercepted — sharp from ${name}.`,
      `${name} cuts out the pass.`,
    ]));
  } else {
    broadcastLine(pick([
      `${name} can't quite reach that pass.`,
      `Just out of reach for ${name}.`,
      `${name} gambles but misses the lane.`,
    ]));
  }
});

gameBus.on('dribble', e => {
  const attacker = pl(e.player);
  const defender = pl(e.targetId);
  const a = attacker?.name ?? String(e.player);
  const d = defender?.name ?? String(e.targetId);
  if (e.success) {
    broadcastLine(pick([
      `${a} skips past ${d}.`,
      `${a} leaves ${d} standing.`,
      `Lovely feet — ${a} round ${d}.`,
      `${a} beats ${d} one-on-one.`,
    ]));
  } else {
    broadcastLine(pick([
      `${d} stands firm against ${a}.`,
      `${d} wins the duel with ${a}.`,
      `${a} can't get past ${d}.`,
      `${d} holds ${a} up.`,
    ]));
  }
});

gameBus.on('offsideCalled', e => {
  const receiver = pl(e.receiverId);
  const name = receiver?.name ?? String(e.receiverId);
  const t = teamLabel(e.team);
  broadcastLine(pick([
    `Flag up — ${name} was offside for ${t}.`,
    `Offside — ${name} went too early for ${t}.`,
    `The assistant's flag — ${name} beyond the last man.`,
    `${name} caught offside in ${t} colours.`,
  ]));
});
