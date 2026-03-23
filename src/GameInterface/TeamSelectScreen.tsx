import { useState, useEffect } from "react";
import { ArrowLeft, Shield, ChevronDown, Gamepad2 } from "lucide-react";
import type { LeagueData, LeagueTeam } from "@/types/playerTypes";
import { createGameSave } from "@/GameInterface/gameSession";

export function TeamSelectScreen() {
  const [leagues, setLeagues] = useState<LeagueData[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedLeague, setSelectedLeague] = useState<string>("");
  const [selectedTeam, setSelectedTeam] = useState<LeagueTeam | null>(null);

  useEffect(() => {
    fetch("/api/leagues")
      .then((r) => r.json())
      .then((data: LeagueData[]) => {
        setLeagues(data);
        if (data.length > 0) {
          setSelectedLeague(data[0]!.slug);
        }
        setLoading(false);
      });
  }, []);

  const activeLeague = leagues.find((l) => l.slug === selectedLeague);
  const teams = activeLeague?.standings ?? [];

  const [starting, setStarting] = useState(false);

  async function handleStart() {
    if (!selectedTeam || !activeLeague || starting) return;
    setStarting(true);
    try {
      const clubSlug = selectedTeam.squadId.replace(`${activeLeague.slug}_`, "");
      await createGameSave({
        leagueSlug: activeLeague.slug,
        leagueName: activeLeague.name,
        clubSlug,
        clubName: selectedTeam.name,
        clubColors: selectedTeam.colors,
        clubMoney: 0,
      });
      window.location.href = "/dashboard";
    } catch {
      setStarting(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-muted-foreground text-sm">Loading leagues...</p>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-background">
      {/* Subtle background */}
      <div className="absolute inset-0 bg-gradient-to-b from-[oklch(0.14_0.03_var(--team-hue))] via-background to-background" />

      <div className="relative z-10 flex flex-col min-h-screen">
        <header className="p-4">
          <a
            href="/"
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-all font-semibold no-underline"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="text-sm uppercase tracking-wider">Back</span>
          </a>
        </header>

        <main className="flex-1 flex flex-col items-center justify-center px-4 pb-12">
          <div className="text-center mb-8">
            <h1 className="text-3xl md:text-4xl font-black font-display text-foreground uppercase tracking-wider m-0">
              Choose Your <span className="text-primary glow-text">Club</span>
            </h1>
            <p className="text-sm text-muted-foreground mt-2 m-0">
              Pick a team to manage. Your journey starts here.
            </p>
          </div>

          {/* League tabs */}
          <div className="flex gap-1 p-1 card-arcade rounded-xl mb-6 flex-wrap justify-center">
            {leagues.map((l) => (
              <button
                key={l.slug}
                onClick={() => {
                  setSelectedLeague(l.slug);
                  setSelectedTeam(null);
                }}
                className={`px-4 py-2 rounded-lg text-sm font-bold uppercase tracking-wide transition-all cursor-pointer border-0 ${
                  l.slug === selectedLeague
                    ? "bg-primary text-primary-foreground glow-primary-sm"
                    : "text-muted-foreground hover:text-foreground hover:bg-secondary/50 bg-transparent"
                }`}
              >
                {l.name}
              </button>
            ))}
          </div>

          {/* Team grid */}
          <div className="w-full max-w-4xl">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {teams.map((team) => {
                const isSelected = selectedTeam?.squadId === team.squadId;
                return (
                  <button
                    key={team.squadId}
                    onClick={() => setSelectedTeam(team)}
                    className={`flex items-center gap-3 p-4 rounded-xl border transition-all cursor-pointer text-left ${
                      isSelected
                        ? "border-primary bg-primary/15 glow-primary-sm"
                        : "border-border bg-card/50 hover:border-primary/30 hover:bg-card"
                    }`}
                  >
                    <span
                      className="w-10 h-10 rounded-full border border-border shrink-0"
                      style={{
                        background: `linear-gradient(135deg, ${team.colors[0]} 50%, ${team.colors[1]} 50%)`,
                      }}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-foreground text-sm truncate">{team.name}</div>
                      <div className="text-[10px] text-muted-foreground uppercase tracking-wider">
                        Select Team
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected team detail + start */}
          {selectedTeam && (
            <div className="mt-8 w-full max-w-md">
              <div className="card-arcade rounded-xl border-glow p-6 text-center space-y-4">
                <span
                  className="inline-block w-16 h-16 rounded-full border-2 border-border"
                  style={{
                    background: `linear-gradient(135deg, ${selectedTeam.colors[0]} 50%, ${selectedTeam.colors[1]} 50%)`,
                  }}
                />
                <h2 className="text-xl font-black font-display text-foreground uppercase tracking-wider m-0">
                  {selectedTeam.name}
                </h2>
                <p className="text-xs text-muted-foreground m-0">
                  {activeLeague?.name} · Season {activeLeague?.season}
                </p>
                <div className="flex justify-center gap-4 text-xs">
                  <div className="card-arcade rounded-lg px-3 py-2">
                    <span className="text-muted-foreground">League Position</span>
                    <span className="ml-2 font-black text-primary font-display">
                      #{teams.indexOf(selectedTeam) + 1}
                    </span>
                  </div>
                </div>

                <button
                  onClick={handleStart}
                  disabled={starting}
                  className="w-full py-4 bg-primary text-primary-foreground rounded-xl font-bold text-lg uppercase tracking-wider transition-all hover:scale-[1.02] active:scale-[0.98] glow-primary cursor-pointer border-0 flex items-center justify-center gap-3 disabled:opacity-60 disabled:pointer-events-none"
                >
                  <Gamepad2 className="w-6 h-6" />
                  {starting ? "Creating Save..." : "Start Managing"}
                </button>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
