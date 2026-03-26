import { useState, useEffect } from "react";
import { ArrowLeft, Gamepad2, Lock } from "lucide-react";
import type { LeagueData, LeagueTeam } from "@/types/playerTypes";
import { createGameSave } from "@/GameInterface/gameSession";
import countriesRaw from "@/Data/countries.json";

type CountryEntry = {
  slug: string;
  name: string;
  flag: string;
  iso2: string;
  playable: boolean;
};

const countries: CountryEntry[] = Object.values(countriesRaw as Record<string, CountryEntry>);

type Step = "country" | "team";

export function TeamSelectScreen() {
  const [step, setStep] = useState<Step>("country");
  const [leagues, setLeagues] = useState<LeagueData[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCountry, setSelectedCountry] = useState<CountryEntry | null>(null);
  const [selectedLeague, setSelectedLeague] = useState<string>("");
  const [selectedTeam, setSelectedTeam] = useState<LeagueTeam | null>(null);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    fetch("/api/leagues")
      .then((r) => r.json())
      .then((data: LeagueData[]) => {
        setLeagues(data);
        setLoading(false);
      });
  }, []);

  function handleSelectCountry(country: CountryEntry) {
    if (!country.playable) return;
    setSelectedCountry(country);
    setSelectedTeam(null);
    const countryLeagues = leagues.filter((l) => l.country === country.name);
    setSelectedLeague(countryLeagues[0]?.slug ?? "");
    setStep("team");
  }

  function handleBackToCountry() {
    setStep("country");
    setSelectedCountry(null);
    setSelectedLeague("");
    setSelectedTeam(null);
  }

  const countryLeagues = selectedCountry
    ? leagues.filter((l) => l.country === selectedCountry.name)
    : [];
  const activeLeague = countryLeagues.find((l) => l.slug === selectedLeague);
  const teams = activeLeague?.standings ?? [];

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
      <div className="absolute inset-0 bg-gradient-to-b from-[oklch(0.14_0.03_var(--team-hue))] via-background to-background" />

      <div className="relative z-10 flex flex-col min-h-screen">
        <header className="p-4">
          {step === "country" ? (
            <a
              href="/"
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-all font-semibold no-underline"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="text-sm uppercase tracking-wider">Back</span>
            </a>
          ) : (
            <button
              onClick={handleBackToCountry}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-all font-semibold border-0 bg-transparent cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="text-sm uppercase tracking-wider">Countries</span>
            </button>
          )}
        </header>

        <main className="flex-1 flex flex-col items-center justify-center px-4 pb-12">
          {step === "country" && (
            <>
              <div className="text-center mb-8">
                <h1 className="text-3xl md:text-4xl font-black font-display text-foreground uppercase tracking-wider m-0">
                  Select a <span className="text-primary glow-text">Country</span>
                </h1>
                <p className="text-sm text-muted-foreground mt-2 m-0">
                  Choose the league you want to manage in.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 w-full max-w-3xl">
                {countries.map((country) => (
                  <button
                    key={country.slug}
                    onClick={() => handleSelectCountry(country)}
                    disabled={!country.playable}
                    className={`relative flex flex-col items-center gap-3 p-5 rounded-xl border transition-all cursor-pointer text-center group ${
                      country.playable
                        ? "border-border bg-card/50 hover:border-primary/60 hover:bg-card hover:scale-[1.03] active:scale-[0.98]"
                        : "border-border/40 bg-card/20 opacity-50 cursor-not-allowed"
                    }`}
                  >
                    <span
                      className={`fi fi-${country.flag} text-5xl rounded-sm`}
                      style={{ fontSize: "3rem", lineHeight: 1 }}
                    />
                    <span className="font-bold text-sm text-foreground">{country.name}</span>
                    {!country.playable && (
                      <span className="absolute top-2 right-2 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground bg-secondary/70 rounded-full px-2 py-0.5">
                        <Lock className="w-2.5 h-2.5" />
                        Soon
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </>
          )}

          {step === "team" && selectedCountry && (
            <>
              <div className="text-center mb-8">
                <div className="flex items-center justify-center gap-3 mb-2">
                  <span
                    className={`fi fi-${selectedCountry.flag} rounded-sm`}
                    style={{ fontSize: "2rem", lineHeight: 1 }}
                  />
                  <h1 className="text-3xl md:text-4xl font-black font-display text-foreground uppercase tracking-wider m-0">
                    Choose Your <span className="text-primary glow-text">Club</span>
                  </h1>
                </div>
                <p className="text-sm text-muted-foreground mt-2 m-0">
                  Pick a team to manage in {selectedCountry.name}.
                </p>
              </div>

              {/* League tabs */}
              {countryLeagues.length > 1 && (
                <div className="flex gap-1 p-1 card-arcade rounded-xl mb-6 flex-wrap justify-center">
                  {countryLeagues.map((l) => (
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
              )}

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
            </>
          )}
        </main>
      </div>
    </div>
  );
}
