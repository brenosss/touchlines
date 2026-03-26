import { useState, useEffect } from "react";
import { ArrowLeft, Gamepad2, Lock, Search, CheckCircle2, ChevronRight } from "lucide-react";
import type { LeagueData, LeagueTeam } from "@/types/playerTypes";
import { createGameSave } from "@/GameInterface/gameSession";
import countriesRaw from "@/Data/countries.json";

type CountryEntry = {
  slug: string;
  name: string;
  flag: string;
  iso2: string;
  playable: boolean;
  headline: string;
};

const countries: CountryEntry[] = Object.values(countriesRaw as Record<string, CountryEntry>);

const BRAZIL_COLORS = { green: "#009C3B", yellow: "#FFDF00" };

type Step = "country" | "team";

export function TeamSelectScreen() {
  const [step, setStep] = useState<Step>("country");
  const [leagues, setLeagues] = useState<LeagueData[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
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

  const filteredCountries = search.trim()
    ? countries.filter((c) => c.name.toLowerCase().includes(search.toLowerCase()))
    : countries;

  function handleCountryClick(country: CountryEntry) {
    if (!country.playable) return;
    setSelectedCountry(country);
    const cl = leagues.filter((l) => l.country === country.name);
    setSelectedLeague(cl[0]?.slug ?? "");
    setSelectedTeam(null);
  }

  function handleConfirmCountry() {
    if (!selectedCountry) return;
    setStep("team");
    setSelectedTeam(null);
  }

  function handleBackToCountry() {
    setStep("country");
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
        <p className="text-muted-foreground text-sm tracking-widest uppercase">Loading...</p>
      </div>
    );
  }

  /* ─── STEP 1: Country Selection ──────────────────────────────── */
  if (step === "country") {
    return (
      <div className="relative min-h-screen w-full bg-background flex flex-col overflow-hidden">
        {/* BG gradient */}
        <div className="absolute inset-0 bg-gradient-to-br from-[oklch(0.16_0.04_var(--team-hue))] via-background to-background pointer-events-none" />

        {/* Content */}
        <div className="relative z-10 flex-1 flex flex-col px-8 pt-10 pb-0 max-w-4xl mx-auto w-full">
          {/* Terminal label */}
          <div className="flex items-center gap-2 mb-3">
            <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
            <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-primary">
              Regional Selection Terminal
            </span>
          </div>

          {/* Title */}
          <h1 className="text-5xl font-black font-display uppercase tracking-tight leading-none m-0 mb-2 text-foreground">
            Choose Your{" "}
            <span className="text-primary glow-text">Territory</span>
          </h1>
          <p className="text-sm text-muted-foreground m-0 mb-8 max-w-lg">
            Select a host nation to unlock local professional divisions and begin your tactical
            ascent.
          </p>

          {/* Search */}
          <div className="relative mb-6">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            <input
              type="text"
              placeholder="Search territory..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-11 pr-4 py-3 bg-card/50 border border-border/60 rounded-xl text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/60 transition-colors uppercase tracking-widest placeholder:normal-case placeholder:tracking-normal"
            />
          </div>

          {/* Country grid */}
          <div className="grid grid-cols-3 gap-4 overflow-y-auto pb-4">
            {filteredCountries.map((country) => {
              const isSelected = selectedCountry?.slug === country.slug;
              const isBrazil = country.slug === "brazil";

              return (
                <button
                  key={country.slug}
                  onClick={() => handleCountryClick(country)}
                  disabled={!country.playable}
                  className={`relative flex flex-col rounded-2xl overflow-hidden border-2 transition-all duration-200 text-left ${
                    isSelected
                      ? "border-primary glow-primary scale-[1.02]"
                      : country.playable
                        ? "border-border/40 hover:border-primary/50 hover:scale-[1.01] cursor-pointer"
                        : "border-border/20 opacity-45 cursor-not-allowed"
                  }`}
                  style={
                    isSelected && isBrazil
                      ? { boxShadow: `0 0 24px 4px ${BRAZIL_COLORS.green}55, 0 0 6px 1px ${BRAZIL_COLORS.yellow}33` }
                      : undefined
                  }
                >
                  {/* Flag area */}
                  <div className="relative w-full bg-[oklch(0.10_0.015_var(--team-hue))]" style={{ paddingBottom: "62%" }}>
                    <span
                      className={`fi fi-${country.flag}`}
                      style={{
                        position: "absolute",
                        inset: 0,
                        display: "block",
                        width: "100%",
                        height: "100%",
                        backgroundSize: "cover",
                        backgroundPosition: "center",
                      }}
                    />

                    {/* ACTIVE badge */}
                    {isSelected && (
                      <span className="absolute top-2 right-2 text-[9px] font-black uppercase tracking-widest bg-primary text-primary-foreground px-2 py-0.5 rounded-full">
                        Active
                      </span>
                    )}

                    {/* Lock badge */}
                    {!country.playable && (
                      <span className="absolute top-2 right-2 flex items-center gap-1 text-[9px] font-black uppercase tracking-widest bg-black/70 text-muted-foreground px-2 py-0.5 rounded-full border border-border/30">
                        <Lock className="w-2.5 h-2.5" />
                        Soon
                      </span>
                    )}

                    {/* Brazil color strip */}
                    {isBrazil && (
                      <div
                        className="absolute bottom-0 left-0 right-0 h-1"
                        style={{
                          background: `linear-gradient(90deg, ${BRAZIL_COLORS.green} 0%, ${BRAZIL_COLORS.yellow} 50%, ${BRAZIL_COLORS.green} 100%)`,
                        }}
                      />
                    )}
                  </div>

                  {/* Name row */}
                  <div
                    className={`px-3 py-2.5 flex items-center gap-2 ${
                      isSelected ? "bg-primary/10" : "bg-card/60"
                    }`}
                  >
                    {isSelected ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" />
                    ) : (
                      <span className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span
                      className={`font-black italic uppercase tracking-widest text-xs ${
                        isSelected ? "text-primary" : "text-foreground/80"
                      }`}
                      style={
                        isSelected && isBrazil
                          ? { color: BRAZIL_COLORS.green }
                          : undefined
                      }
                    >
                      {country.name}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Headline strip — appears when a country is selected */}
        <div
          className={`relative z-10 transition-all duration-300 ${selectedCountry ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2 pointer-events-none"}`}
        >
          {selectedCountry && (
            <div className="border-t border-border/30 bg-card/20 px-8 py-4 max-w-4xl mx-auto w-full">
              <p
                className="text-[11px] text-muted-foreground leading-relaxed m-0"
                dangerouslySetInnerHTML={{ __html: selectedCountry.headline }}
              />
            </div>
          )}
        </div>

        {/* Bottom action bar */}
        <div className="relative z-10 border-t border-border/40 bg-card/30 backdrop-blur-sm px-8 py-4 flex items-center justify-between">
          <a
            href="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-border/60 text-muted-foreground hover:text-foreground hover:border-primary/40 transition-all font-black text-xs uppercase tracking-widest no-underline"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </a>

          <button
            onClick={handleConfirmCountry}
            disabled={!selectedCountry}
            className="inline-flex items-center gap-2 px-7 py-2.5 rounded-xl bg-primary text-primary-foreground font-black text-xs uppercase tracking-widest transition-all hover:scale-[1.02] active:scale-[0.98] glow-primary disabled:opacity-25 disabled:pointer-events-none border-0 cursor-pointer"
            style={
              selectedCountry?.slug === "brazil"
                ? { background: BRAZIL_COLORS.green, color: "#000" }
                : undefined
            }
          >
            Confirm Selection
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  /* ─── STEP 2: Club Selection ─────────────────────────────────── */
  return (
    <div className="relative min-h-screen w-full bg-background flex flex-col overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-[oklch(0.16_0.04_var(--team-hue))] via-background to-background pointer-events-none" />

      {/* Header */}
      <div className="relative z-10 border-b border-border/40 px-8 py-5 flex items-center gap-4">
        <span
          className={`fi fi-${selectedCountry?.flag} rounded-sm shrink-0`}
          style={{ fontSize: "1.75rem", lineHeight: 1 }}
        />
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-primary m-0">
            Selection Phase
          </p>
          <h1 className="text-2xl font-black font-display text-foreground uppercase tracking-wider m-0 leading-none">
            {activeLeague?.name ?? selectedCountry?.name}
          </h1>
        </div>

        {countryLeagues.length > 1 && (
          <div className="ml-auto flex gap-1 p-1 bg-card/50 rounded-lg border border-border/40">
            {countryLeagues.map((l) => (
              <button
                key={l.slug}
                onClick={() => {
                  setSelectedLeague(l.slug);
                  setSelectedTeam(null);
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-bold uppercase tracking-wide transition-all cursor-pointer border-0 ${
                  l.slug === selectedLeague
                    ? "bg-primary text-primary-foreground glow-primary-sm"
                    : "text-muted-foreground hover:text-foreground bg-transparent"
                }`}
              >
                {l.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Content */}
      <div className="relative z-10 flex-1 flex overflow-hidden min-h-0">
        {/* Team list */}
        <div className="w-72 xl:w-80 border-r border-border/40 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto">
            {teams.map((team, i) => {
              const isSelected = selectedTeam?.squadId === team.squadId;
              return (
                <button
                  key={team.squadId}
                  onClick={() => setSelectedTeam(team)}
                  className={`w-full flex items-center gap-3 px-5 py-3.5 border-b border-border/30 transition-all cursor-pointer text-left border-l-2 ${
                    isSelected
                      ? "bg-primary/15 border-l-primary"
                      : "hover:bg-card/50 border-l-transparent"
                  }`}
                >
                  <span
                    className="w-8 h-8 rounded-full border border-border/60 shrink-0"
                    style={{
                      background: `linear-gradient(135deg, ${team.colors[0]} 50%, ${team.colors[1]} 50%)`,
                    }}
                  />
                  <div className="flex-1 min-w-0">
                    <div
                      className={`font-bold text-sm truncate ${isSelected ? "text-primary" : "text-foreground"}`}
                    >
                      {team.name}
                    </div>
                    <div className="text-[10px] text-muted-foreground uppercase tracking-wider">
                      #{i + 1} · {activeLeague?.name}
                    </div>
                  </div>
                  {isSelected && <ChevronRight className="w-4 h-4 text-primary shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Team detail */}
        <div className="flex-1 flex flex-col items-center justify-center p-8 xl:p-12">
          {!selectedTeam ? (
            <p className="text-muted-foreground text-xs uppercase tracking-widest">
              Select a club from the list
            </p>
          ) : (
            <div className="w-full max-w-lg space-y-6">
              <div className="flex items-center gap-5">
                <span
                  className="w-20 h-20 rounded-full border-2 border-border shrink-0 glow-primary-sm"
                  style={{
                    background: `linear-gradient(135deg, ${selectedTeam.colors[0]} 50%, ${selectedTeam.colors[1]} 50%)`,
                  }}
                />
                <div>
                  <h2 className="text-3xl font-black font-display text-foreground uppercase tracking-wide m-0 leading-none">
                    {selectedTeam.name}
                  </h2>
                  <p className="text-xs text-muted-foreground mt-1 m-0 uppercase tracking-wider">
                    {activeLeague?.name} · Season {activeLeague?.season}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="card-arcade rounded-xl p-4 border border-border/50">
                  <p className="text-[10px] uppercase tracking-widest text-muted-foreground m-0 mb-1">
                    Current Position
                  </p>
                  <p className="text-2xl font-black font-display text-primary m-0">
                    #{teams.indexOf(selectedTeam) + 1}
                  </p>
                </div>
                <div className="card-arcade rounded-xl p-4 border border-border/50">
                  <p className="text-[10px] uppercase tracking-widest text-muted-foreground m-0 mb-1">
                    Club Colors
                  </p>
                  <div className="flex items-center gap-2 mt-1">
                    <span
                      className="w-5 h-5 rounded-full border border-border/60"
                      style={{ background: selectedTeam.colors[0] }}
                    />
                    <span
                      className="w-5 h-5 rounded-full border border-border/60"
                      style={{ background: selectedTeam.colors[1] }}
                    />
                    <span className="text-xs text-muted-foreground font-mono">
                      {selectedTeam.colors[0]}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom bar */}
      <div className="relative z-10 border-t border-border/40 bg-card/30 backdrop-blur-sm px-8 py-4 flex items-center justify-between">
        <button
          onClick={handleBackToCountry}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-border/60 text-muted-foreground hover:text-foreground hover:border-primary/40 transition-all font-black text-xs uppercase tracking-widest bg-transparent cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>

        {selectedTeam && (
          <p className="text-xs text-muted-foreground uppercase tracking-wider hidden sm:block">
            {selectedTeam.name} · {activeLeague?.name}
          </p>
        )}

        <button
          onClick={handleStart}
          disabled={!selectedTeam || starting}
          className="inline-flex items-center gap-2 px-7 py-2.5 rounded-xl bg-primary text-primary-foreground font-black text-xs uppercase tracking-widest transition-all hover:scale-[1.02] active:scale-[0.98] glow-primary disabled:opacity-25 disabled:pointer-events-none border-0 cursor-pointer"
        >
          <Gamepad2 className="w-4 h-4" />
          {starting ? "Creating Save..." : "Confirm Selection"}
        </button>
      </div>
    </div>
  );
}
