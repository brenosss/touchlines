import { useState, useEffect, useRef } from "react";
import { Pause, Play, BarChart3, Settings } from "lucide-react";
import { PixiPitch } from "@/GraficsEngine/PixiPitch";
import { createMatchState } from "@/GameEngine/Domain/gameState";
import { gameBus } from "@/GameEngine/Infrastructure/EventBus";
import { setDebugMode } from "@/GameEngine/Suport/DebugLog";
import { initRatings, getAllRatings } from "@/GameEngine/Domain/PlayerRating";
import { initStats } from "@/GameEngine/Domain/Statistics";
import "@/GameEngine/Suport/DebugSubscriber";
import "@/GameInterface/Broadcast/BroadcastSubscriber";
import "@/GameEngine/Domain/Statistics";
import type { GameState, TeamId, Formation } from "@/GameEngine/types";
import type { RosterPlayer } from "@/types/playerTypes";
import type { TacticsSave } from "@/types/tacticsTypes";
import { DEFAULT_TACTICS } from "@/types/tacticsTypes";
import { loadSession } from "@/GameInterface/gameSession";

const MATCH_END_TO_RESULT_MS = 3500;
import { applyTeamTacticsConfig } from "@/GameEngine/Configs/DefenseConfig";
import { applyTeamAttackConfig } from "@/GameEngine/Configs/AttackConfig";
import { TeamPanel } from "@/GameInterface/TeamPanel";
import { ScoreBar, type TeamMeta } from "@/GameInterface/ScoreBar";
import { clubLogoUrl, squadLogoUrl } from "@/GameInterface/Components/ClubLogo";
import { DebugPanel } from "@/GameInterface/DebugPanel";
import { StatsPanel } from "@/GameInterface/StatsPanel";
import { GoalOverlay } from "@/GameInterface/GoalOverlay";
import { MatchOverlay } from "@/GameInterface/MatchOverlay";

const PITCH_W = 640;
const PITCH_H = 400;

/** Team A must come from a saved tactics file — no silent defaults. */
function assertSavedMyClubTactics(t: TacticsSave): void {
  if (!t.formation || typeof t.formation !== "string") {
    throw new Error("my club: tactics.formation is missing");
  }
  for (const key of ["pressing_style", "defensive_line", "width", "build_up"] as const) {
    if (t[key] == null || typeof t[key] !== "string") {
      throw new Error(`my club: tactics.${key} is missing`);
    }
  }
  if (typeof t.offside_trap !== "boolean") {
    throw new Error("my club: tactics.offside_trap must be a boolean");
  }
  if (!Array.isArray(t.lineup) || t.lineup.length !== 11) {
    throw new Error(
      `my club: starting lineup must have exactly 11 player IDs (got ${t.lineup?.length ?? 0})`,
    );
  }
  for (let i = 0; i < t.lineup.length; i++) {
    const id = t.lineup[i];
    if (typeof id !== "string" || id.length === 0) {
      throw new Error(`my club: tactics.lineup[${i}] is not a valid player id`);
    }
  }
}

export function MatchScreen() {
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [teamAMeta, setTeamAMeta] = useState<TeamMeta | undefined>();
  const [teamBMeta, setTeamBMeta] = useState<TeamMeta | undefined>();
  const [debug, setDebug] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [paused, setPaused] = useState(false);
  const [gameSpeed, setGameSpeed] = useState(1);
  const [goalFlash, setGoalFlash] = useState<{
    team: TeamId;
    score: { A: number; B: number };
  } | null>(null);
  const [matchOverlay, setMatchOverlay] = useState<"halfTime" | "matchEnd" | null>(null);
  const [ratings, setRatings] = useState<Record<number, number>>(() => getAllRatings());
  const [selectedPlayerId, setSelectedPlayerId] = useState<number | null>(null);
  const goalTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const overlayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const matchEndFinalizeRef = useRef(false);

  // Load match setup — team A requires saved tactics + 11-man lineup (see /api/match-setup?saveId=…)
  useEffect(() => {
    const session = loadSession();
    if (!session?.saveId) {
      setLoadError("No active save — open the game from Continue or New Game first.");
      return;
    }

    const url = `/api/match-setup?saveId=${encodeURIComponent(session.saveId)}`;

    fetch(url)
      .then(async (r) => {
        const body = (await r.json()) as Record<string, unknown>;
        if (!r.ok) {
          const msg = typeof body.error === "string" ? body.error : `match-setup failed (${r.status})`;
          throw new Error(msg);
        }
        return body as {
          save: { leagueSlug: string; clubSlug: string; clubName: string; clubColors: [string, string] };
          mySquad: { players: RosterPlayer[] };
          opponentSquad: { id: string; name: string; colors: [string, string]; players: RosterPlayer[] } | null;
          myFormation: Formation;
          oppFormation: Formation;
          myLineup: string[];
          myTactics: TacticsSave;
        };
      })
      .then((data) => {
        if (!data.myTactics) {
          throw new Error("my club: missing myTactics in match setup response");
        }
        assertSavedMyClubTactics(data.myTactics);
        if (!data.myFormation?.id) {
          throw new Error("my club: missing formation data");
        }
        if (data.myFormation.id !== data.myTactics.formation) {
          throw new Error(
            `formation mismatch: file "${data.myFormation.id}" vs tactics "${data.myTactics.formation}"`,
          );
        }

        const tactics = data.myTactics;
        applyTeamTacticsConfig("A", tactics);
        applyTeamAttackConfig("A", tactics);
        applyTeamTacticsConfig("B", DEFAULT_TACTICS);
        applyTeamAttackConfig("B", DEFAULT_TACTICS);

        const opponentPlayers = data.opponentSquad?.players ?? data.mySquad.players;
        const state = createMatchState(
          data.mySquad.players,
          data.myFormation,
          opponentPlayers,
          data.oppFormation,
          data.myLineup,
        );
        initRatings(state.players.map(p => p.id));
        initStats(state.players.map(p => ({ id: p.id, team: p.team })));
        setRatings(getAllRatings());
        setGameState(state);

        setTeamAMeta({
          name: data.save.clubName,
          primaryColor: data.save.clubColors[0],
          secondaryColor: data.save.clubColors[1],
          logoUrl: clubLogoUrl(data.save.leagueSlug, data.save.clubSlug),
        });
        if (data.opponentSquad) {
          setTeamBMeta({
            name: data.opponentSquad.name,
            primaryColor: data.opponentSquad.colors[0],
            secondaryColor: data.opponentSquad.colors[1],
            logoUrl: squadLogoUrl(
              data.opponentSquad.id,
              data.save.leagueSlug,
              data.opponentSquad.slug,
            ),
          });
        }
      })
      .catch((e: unknown) => {
        setLoadError(e instanceof Error ? e.message : String(e));
      });
  }, []);

  useEffect(() => {
    return gameBus.on("stateChanged", (s) =>
      setGameState({
        ...s,
        score: s.score ?? { A: 0, B: 0 },
        tackleCooldown: s.tackleCooldown ?? 0,
        kickoffCountdown: s.kickoffCountdown ?? 0,
        decisions: s.decisions ?? {},
      }),
    );
  }, []);

  useEffect(() => {
    return gameBus.on("ratingsUpdated", (r) => setRatings({ ...r }));
  }, []);

  useEffect(() => {
    return gameBus.on("goalScored", (data) => {
      if (goalTimerRef.current) clearTimeout(goalTimerRef.current);
      setGoalFlash(data);
      goalTimerRef.current = setTimeout(() => setGoalFlash(null), 2800);
    });
  }, []);

  useEffect(() => {
    return gameBus.on("halfTime", () => {
      if (overlayTimerRef.current) clearTimeout(overlayTimerRef.current);
      setMatchOverlay("halfTime");
      overlayTimerRef.current = setTimeout(() => setMatchOverlay(null), 3500);
    });
  }, []);

  useEffect(() => {
    const unsub = gameBus.on("matchEnd", () => {
      if (overlayTimerRef.current) clearTimeout(overlayTimerRef.current);
      setMatchOverlay("matchEnd");
      if (matchEndFinalizeRef.current) return;
      matchEndFinalizeRef.current = true;

      const session = loadSession();
      const saveId = session?.saveId;
      const matchDate = session?.currentDate ?? "";

      overlayTimerRef.current = setTimeout(() => {
        void (async () => {
          if (saveId) {
            try {
              await fetch(`/api/advance-day/${encodeURIComponent(saveId)}`, { method: "POST" });
            } catch {
              // still navigate — day log may exist
            }
          }
          if (matchDate) {
            window.location.href = `/match-result?date=${encodeURIComponent(matchDate)}`;
          } else {
            window.location.href = "/match-result";
          }
        })();
      }, MATCH_END_TO_RESULT_MS);
    });
    return () => {
      unsub();
      if (overlayTimerRef.current) clearTimeout(overlayTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setDebugMode(debug);
  }, [debug]);

  if (loadError) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <div className="max-w-lg text-center space-y-3">
          <p className="text-destructive font-black font-display uppercase tracking-wider text-sm">Cannot start match</p>
          <p className="text-muted-foreground text-sm leading-relaxed m-0">{loadError}</p>
        </div>
      </div>
    );
  }

  if (!gameState) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <span className="text-muted-foreground text-sm animate-pulse">Loading match…</span>
      </div>
    );
  }

  const teamA = gameState.players.filter((p) => p.team === "A");
  const teamB = gameState.players.filter((p) => p.team === "B");
  const passFromId = gameState.pass?.fromId;
  const passToId = gameState.pass?.toId;
  const score = gameState.score ?? { A: 0, B: 0 };
  const decisions = gameState.decisions;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <GoalOverlay
        scoringTeam={goalFlash?.team ?? null}
        score={goalFlash?.score ?? gameState.score}
      />
      <MatchOverlay
        kind={matchOverlay}
        score={score}
        primaryColorA={teamAMeta?.primaryColor}
        primaryColorB={teamBMeta?.primaryColor}
      />

      {/* Scoreboard Header */}
      <header className="bg-card/80 backdrop-blur-sm border-b border-border px-4 py-3 shrink-0">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <ScoreBar
            scoreA={score.A}
            scoreB={score.B}
            matchTime={gameState.matchTime ?? 0}
            matchPhase={gameState.matchPhase ?? "preMatch"}
            teamA={teamAMeta}
            teamB={teamBMeta}
          />

          <div className="flex items-center gap-2">
            <button
              onClick={() => setPaused((p) => !p)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-secondary/50 border border-border hover:border-primary/50 transition-all font-semibold text-sm cursor-pointer text-foreground"
            >
              {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              {paused ? "Play" : "Pause"}
            </button>
            <button
              onClick={() => setGameSpeed((s) => (s === 1 ? 2 : 1))}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-lg border transition-all font-semibold text-sm cursor-pointer ${
                gameSpeed === 2
                  ? "bg-primary/20 text-primary border-primary/50"
                  : "bg-secondary/50 border-border hover:border-primary/50 text-foreground"
              }`}
            >
              2×
            </button>
            <button
              onClick={() => setShowStats((s) => !s)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg border transition-all font-semibold text-sm cursor-pointer ${
                showStats
                  ? "bg-primary text-primary-foreground border-primary glow-primary-sm"
                  : "bg-secondary/50 border-border hover:border-primary/50 text-foreground"
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              Stats
            </button>
            <button
              onClick={() => setDebug((d) => !d)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg border transition-all font-semibold text-sm cursor-pointer ${
                debug
                  ? "bg-chart-4/20 text-chart-4 border-chart-4/50"
                  : "bg-secondary/50 border-border hover:border-primary/50 text-foreground"
              }`}
            >
              <Settings className="w-4 h-4" />
              Debug
            </button>
          </div>
        </div>
      </header>

      {/* Main Match View */}
      <main className="flex-1 flex overflow-hidden">
        <TeamPanel
          team="A"
          players={teamA}
          score={score.A}
          ballHolderId={gameState.ballHolderId}
          passFromId={passFromId}
          passToId={passToId}
          decisions={decisions}

          ratings={ratings}
          selectedPlayerId={selectedPlayerId}
          onSelectPlayer={setSelectedPlayerId}
        />

        <div className="flex-1 flex flex-col min-w-0">
          <div className="flex-1 flex items-center justify-center">
            <PixiPitch
              canvasWidth={PITCH_W}
              canvasHeight={PITCH_H}
              paused={paused}
              debugMode={debug}
              initialState={gameState}
              gameSpeed={gameSpeed}
              teamAColor={teamAMeta?.primaryColor}
              teamBColor={teamBMeta?.primaryColor}
            />
          </div>
          {showStats && <StatsPanel players={gameState.players} />}
          {debug && <DebugPanel gameState={gameState} selectedPlayerId={selectedPlayerId} ballHolderId={gameState.ballHolderId} />}
        </div>

        <TeamPanel
          team="B"
          players={teamB}
          score={score.B}
          ballHolderId={gameState.ballHolderId}
          passFromId={passFromId}
          passToId={passToId}
          decisions={decisions}

          ratings={ratings}
          selectedPlayerId={selectedPlayerId}
          onSelectPlayer={setSelectedPlayerId}
        />
      </main>
    </div>
  );
}
