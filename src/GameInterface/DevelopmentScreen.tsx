import { useState, useEffect, useMemo } from "react";
import { TopNavigation } from "@/GameInterface/Components/TopNavigation";
import { StatusBar } from "@/GameInterface/Components/StatusBar";
import { loadSession } from "@/GameInterface/gameSession";
import { PlayerProfile } from "@/GameInterface/Development/PlayerProfile";
import { AttributesPanel } from "@/GameInterface/Development/AttributesPanel";
import { PlayerSelector } from "@/GameInterface/Development/PlayerSelector";
import { RecentTrend } from "@/GameInterface/Development/RecentTrend";
import { DevelopmentExplanation } from "@/GameInterface/Development/DevelopmentExplanation";
import { DevelopmentWarnings } from "@/GameInterface/Development/DevelopmentWarnings";
import { ATTRIBUTE_LABELS } from "@/GameInterface/AttributeLabels";
import type { AttributeId } from "@/GameInterface/AttributeLabels";
import type { Squad, RosterPlayer, DevelopmentProgress, PlayerStatsRecord } from "@/types/playerTypes";
import type { AgePhase, DevStatus } from "@/GameInterface/Development/PlayerProfile";
import type { DevAttribute, AttrFocus } from "@/GameInterface/Development/AttributesPanel";
import type { PlayerOption } from "@/GameInterface/Development/PlayerSelector";
import type { TrendDirection } from "@/GameInterface/Development/RecentTrend";

function getAgePhase(age: number): AgePhase {
  if (age <= 23) return "Developing";
  if (age <= 27) return "Approaching Peak";
  if (age <= 31) return "At Peak";
  return "Declining";
}

function getDevStatus(age: number, progress: DevelopmentProgress | undefined): DevStatus {
  if (!progress) return "stable";
  const total = Object.values(progress).reduce((a, b) => a + b, 0);
  if (age >= 32) return "declining";
  if (total > 50) return "improving";
  return "stable";
}

const PRIMARY_ATTRS: Record<string, AttributeId[]> = {
  ST:  ["finishing", "shotPower"],
  CF:  ["finishing", "firstTouch"],
  LW:  ["dribbling", "speed"],
  RW:  ["dribbling", "speed"],
  AM:  ["vision", "passing"],
  CM:  ["passing", "vision"],
  CDM: ["tackling", "pressing"],
  DM:  ["tackling", "pressing"],
  CB:  ["tackling", "pressing"],
  LB:  ["speed", "tackling"],
  RB:  ["speed", "tackling"],
  GK:  ["firstTouch", "passing"],
};

const SECONDARY_ATTRS: Record<string, AttributeId[]> = {
  ST:  ["speed", "firstTouch"],
  CF:  ["dribbling", "vision"],
  LW:  ["finishing", "acceleration"],
  RW:  ["finishing", "acceleration"],
  AM:  ["dribbling", "firstTouch"],
  CM:  ["firstTouch", "tackling"],
  CDM: ["passing", "vision"],
  DM:  ["passing", "vision"],
  CB:  ["speed", "acceleration"],
  LB:  ["passing", "acceleration"],
  RB:  ["passing", "acceleration"],
  GK:  ["vision", "acceleration"],
};

function getAttrFocus(attrId: AttributeId, position: string): AttrFocus {
  if (PRIMARY_ATTRS[position]?.includes(attrId)) return "primary";
  if (SECONDARY_ATTRS[position]?.includes(attrId)) return "secondary";
  return "limited";
}

function getAttrDirection(progress: DevelopmentProgress | undefined, stat: AttributeId): TrendDirection {
  if (!progress) return "stable";
  const dp = progress[stat as keyof DevelopmentProgress] ?? 0;
  if (dp > 5) return "up";
  if (dp < -2) return "down";
  return "stable";
}

// Mirrors PlayerDevelopment.ts dpRequired formula (BASE_COST=10, SCALE=0.10)
function dpRequired(value: number): number {
  return 10 * (1 + value * value * 0.10);
}

function buildDevAttributes(player: RosterPlayer): DevAttribute[] {
  const pos = player.positions[0] ?? "CM";
  const stats = player.stats as unknown as Record<string, number>;
  const attrIds: AttributeId[] = ["passing", "vision", "finishing", "shotPower", "pressing", "tackling", "speed", "acceleration", "firstTouch", "dribbling"];
  return attrIds.map((id) => {
    const value = stats[id] ?? 0;
    const dp    = player.progress?.[id as keyof DevelopmentProgress];
    const progressPct = dp !== undefined ? Math.max(0, dp) / dpRequired(value) : undefined;
    return {
      name: ATTRIBUTE_LABELS[id].label,
      value,
      direction: getAttrDirection(player.progress, id),
      focus: getAttrFocus(id, pos),
      progressPct,
    };
  });
}

function buildRoleFocus(player: RosterPlayer): { primary: string[]; secondary: string[]; limited: string[] } {
  const pos = player.positions[0] ?? "CM";
  const primary = (PRIMARY_ATTRS[pos] ?? []).map((id) => ATTRIBUTE_LABELS[id].label);
  const secondary = (SECONDARY_ATTRS[pos] ?? []).map((id) => ATTRIBUTE_LABELS[id].label);
  const allPrimSec = new Set([...(PRIMARY_ATTRS[pos] ?? []), ...(SECONDARY_ATTRS[pos] ?? [])]);
  const limited = (Object.keys(ATTRIBUTE_LABELS) as AttributeId[])
    .filter((id) => !allPrimSec.has(id))
    .map((id) => ATTRIBUTE_LABELS[id].label);
  return { primary, secondary, limited };
}

function buildExplanation(player: RosterPlayer): string {
  const phase = getAgePhase(player.age);
  const status = getDevStatus(player.age, player.progress);

  if (phase === "Developing" && status === "improving")
    return "Young and developing well. Regular playing time and good form are accelerating growth in key areas.";
  if (phase === "Developing")
    return "Still in the development phase. Needs consistent match time and good performances to continue progressing.";
  if (phase === "Approaching Peak")
    return "Approaching peak years with continued improvement potential in key areas.";
  if (phase === "At Peak")
    return "At peak age, maintaining level through consistent performances. Mental attributes can still grow.";
  if (status === "declining")
    return "Age-related physical decline is affecting this player. Mental and technical attributes remain more stable.";
  return "Development is progressing as expected for this player's age and role.";
}

function buildWarnings(player: RosterPlayer): string[] {
  const warnings: string[] = [];
  if (player.age >= 32) warnings.push("Physical attributes declining due to age");
  if (player.age >= 34) warnings.push("Consider reducing match load");
  const log = player.seasonLog;
  if (log && log.morale < 40) warnings.push("Low morale is hindering development");
  if (log && log.fitness < 50) warnings.push("Poor fitness — risk of injury and slower growth");
  if (log && log.appearances === 0) warnings.push("No match time — development stalled");
  return warnings;
}

function buildRecentForm(player: RosterPlayer): TrendDirection[] {
  const status = getDevStatus(player.age, player.progress);
  if (status === "improving") return ["up", "up", "stable", "up", "up"];
  if (status === "declining") return ["down", "stable", "down", "down", "stable"];
  return ["stable", "up", "stable", "stable", "stable"];
}

export function DevelopmentScreen() {
  const [squad, setSquad] = useState<Squad | null>(null);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const session = loadSession();
    if (!session) { window.location.href = "/new-game"; return; }
    fetch(`/api/saves/${session.saveId}/squad/${session.leagueSlug}/${session.clubSlug}`)
      .then((r) => r.json())
      .then((data: Squad) => {
        setSquad(data);
        if (data.players.length > 0) setSelectedPlayerId(data.players[0]!.id);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const player = useMemo(() => squad?.players.find((p) => p.id === selectedPlayerId) ?? null, [squad, selectedPlayerId]);

  const playerOptions = useMemo((): PlayerOption[] => {
    if (!squad) return [];
    return squad.players.map((p) => ({
      id:                p.id,
      name:              p.name,
      position:          p.positions[0] ?? "—",
      role:              p.profile.archetype || p.positions[0] || "Player",
      developmentStatus: getDevStatus(p.age, p.progress),
    }));
  }, [squad]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-muted-foreground text-sm">Loading...</p>
      </div>
    );
  }

  if (!squad || !player) {
    return (
      <div className="min-h-screen bg-background flex flex-col">
        <TopNavigation />
        <main className="flex-1 flex items-center justify-center">
          <p className="text-muted-foreground text-sm">No squad data found.</p>
        </main>
        <StatusBar />
      </div>
    );
  }

  const agePhase = getAgePhase(player.age);
  const devStatus = getDevStatus(player.age, player.progress);
  const attributes = buildDevAttributes(player);
  const roleFocus = buildRoleFocus(player);
  const explanation = buildExplanation(player);
  const warnings = buildWarnings(player);
  const recentForm = buildRecentForm(player);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <TopNavigation />

      <main className="flex-1 p-4 lg:p-6 overflow-auto">
        <div className="max-w-7xl mx-auto space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <h1 className="text-2xl font-black font-display uppercase tracking-wider m-0">
              Player <span className="text-primary">Development</span>
            </h1>
            <PlayerSelector
              players={playerOptions}
              selectedId={selectedPlayerId}
              onSelect={setSelectedPlayerId}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-1 space-y-6">
              <PlayerProfile
                player={{
                  name: player.name,
                  age: player.age,
                  role: player.profile.archetype || player.positions[0] || "Player",
                  agePhase,
                  developmentStatus: devStatus,
                }}
              />
              <RecentTrend trend={recentForm} />
              <DevelopmentWarnings warnings={warnings} />
            </div>

            <div className="lg:col-span-2 space-y-6">
              <AttributesPanel attributes={attributes} />
              <DevelopmentExplanation explanation={explanation} roleFocus={roleFocus} />
            </div>
          </div>
        </div>
      </main>

      <StatusBar />
    </div>
  );
}
