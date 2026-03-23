import { useState, useEffect, useRef } from "react";
import { Pause, Play, BarChart3, Settings } from "lucide-react";
import { PixiPitch } from "@/GraficsEngine/PixiPitch";
import { createMatchState } from "@/GameEngine/Domain/gameState";
import { gameBus } from "@/GameEngine/Infrastructure/EventBus";
import { setDebugMode } from "@/GameEngine/Suport/DebugLog";
import { initRatings, getAllRatings } from "@/GameEngine/Domain/PlayerRating";
import { initStats } from "@/GameEngine/Domain/Statistics";
import "@/GameEngine/Suport/DebugSubscriber";
import "@/GameEngine/Domain/Statistics";
import type { GameState, TeamId, Formation } from "@/GameEngine/types";
import type { RosterPlayer } from "@/Data/playerTypes";
import { TeamPanel } from "@/GameInterface/TeamPanel";
import { ScoreBar } from "@/GameInterface/ScoreBar";
import { DebugPanel } from "@/GameInterface/DebugPanel";
import { StatsPanel } from "@/GameInterface/StatsPanel";
import { GoalOverlay } from "@/GameInterface/GoalOverlay";
import { MatchOverlay } from "@/GameInterface/MatchOverlay";

const PITCH_W = 640;
const PITCH_H = 400;

export function MatchScreen() {
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [debug, setDebug] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [paused, setPaused] = useState(false);
  const [goalFlash, setGoalFlash] = useState<{
    team: TeamId;
    score: { A: number; B: number };
  } | null>(null);
  const [matchOverlay, setMatchOverlay] = useState<"halfTime" | "matchEnd" | null>(null);
  const [ratings, setRatings] = useState<Record<number, number>>(() => getAllRatings());
  const goalTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const overlayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load match setup from save file + squad data
  useEffect(() => {
    fetch("/api/match-setup")
      .then(r => r.json())
      .then((data: {
        mySquad:      { players: RosterPlayer[] };
        opponentSquad: { players: RosterPlayer[] } | null;
        myFormation:  Formation;
        oppFormation: Formation;
        myLineup?:    string[];
      }) => {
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
    return gameBus.on("matchEnd", () => {
      if (overlayTimerRef.current) clearTimeout(overlayTimerRef.current);
      setMatchOverlay("matchEnd");
    });
  }, []);

  useEffect(() => {
    setDebugMode(debug);
  }, [debug]);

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
      <MatchOverlay kind={matchOverlay} score={score} />

      {/* Scoreboard Header */}
      <header className="bg-card/80 backdrop-blur-sm border-b border-border px-4 py-3 shrink-0">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <ScoreBar
            scoreA={score.A}
            scoreB={score.B}
            matchTime={gameState.matchTime ?? 0}
            matchPhase={gameState.matchPhase ?? "preMatch"}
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
        />

        <div className="flex-1 flex flex-col min-w-0">
          <div className="flex-1 flex items-center justify-center">
            <PixiPitch canvasWidth={PITCH_W} canvasHeight={PITCH_H} paused={paused} debugMode={debug} initialState={gameState} />
          </div>
          {showStats && <StatsPanel players={gameState.players} />}
          {debug && <DebugPanel gameState={gameState} />}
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
        />
      </main>
    </div>
  );
}
