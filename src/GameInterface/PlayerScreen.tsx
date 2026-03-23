import { useState, useEffect } from "react";
import { ArrowLeft } from "lucide-react";
import type { Squad, RosterPlayer } from "@/types/playerTypes";
import { ATTRIBUTE_GROUPS, ATTRIBUTE_LABELS } from "@/GameInterface/AttributeLabels";
import type { AttributeId } from "@/GameInterface/AttributeLabels";
import { AttributeLabelsPanel } from "@/GameInterface/AttributeLabelsPanel";
import { loadSession } from "@/GameInterface/gameSession";

const HIGH_ATTR_THRESHOLD = 7;

function AttrRow({
  label,
  value,
  description,
}: {
  label: string;
  value: number;
  description?: string;
}) {
  const isHigh = value >= HIGH_ATTR_THRESHOLD;
  return (
    <div className="flex items-center justify-between gap-3 py-1.5 border-b border-border/30 last:border-0">
      <span className="text-xs text-muted-foreground truncate" title={description}>
        {label}
      </span>
      <span
        className={`text-sm font-bold tabular-nums shrink-0 ${
          isHigh ? "text-primary" : "text-foreground"
        }`}
      >
        {value}
      </span>
    </div>
  );
}

function AttributeBlock({
  title,
  ids,
  stats,
}: {
  title: string;
  ids: AttributeId[];
  stats: Record<string, number>;
}) {
  return (
    <div className="card-arcade rounded-xl overflow-hidden">
      <div className="px-3 py-2 border-b border-border bg-secondary/30">
        <h3 className="text-xs font-bold text-foreground uppercase tracking-wider m-0">
          {title}
        </h3>
      </div>
      <div className="px-3 py-2">
        {ids.map((id) => {
          const meta = ATTRIBUTE_LABELS[id];
          const value = stats[id] ?? 0;
          return (
            <AttrRow key={id} label={meta.label} value={value} description={meta.description} />
          );
        })}
      </div>
    </div>
  );
}

export function PlayerScreen({
  playerId,
  league,
  club,
}: {
  playerId: string;
  league: string;
  club: string;
}) {
  const [player, setPlayer] = useState<RosterPlayer | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const session = loadSession();
    if (!session) {
      window.location.href = "/new-game";
      return;
    }
    const url = `/api/saves/${session.saveId}/squad/${league}/${club}`;
    fetch(url)
      .then((r) => r.json())
      .then((data: Squad) => {
        const found = data.players.find((p) => p.id === playerId) ?? null;
        setPlayer(found);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [league, club, playerId]);

  const backTo = `/squad/${league}/${club}`;

  if (loading) {
    return <p className="text-muted-foreground text-sm p-6">Loading player...</p>;
  }

  if (!player) {
    return (
      <div className="space-y-4 max-w-2xl p-6">
        <a
          href={backTo}
          className="flex items-center gap-2 px-3 py-2 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-all font-semibold no-underline w-fit"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="text-sm uppercase tracking-wider">Back to squad</span>
        </a>
        <p className="text-muted-foreground text-sm">Player not found.</p>
      </div>
    );
  }

  const stats = player.stats as unknown as Record<string, number>;
  const footLabel = player.preferredFoot === "left" ? "Left" : "Right";

  return (
    <div className="p-4 overflow-auto">
      <div className="max-w-5xl mx-auto space-y-6">
        <a
          href={backTo}
          className="flex items-center gap-2 px-3 py-2 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-all font-semibold no-underline w-fit"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="text-sm uppercase tracking-wider">Back</span>
        </a>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-4">
            <div className="card-arcade rounded-xl overflow-hidden border-glow">
              <div className="p-5 border-b border-border">
                <div className="flex items-start gap-4">
                  <div className="w-20 h-20 rounded-full bg-muted flex items-center justify-center text-2xl font-bold text-foreground shrink-0">
                    {player.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h1 className="text-xl font-black text-foreground m-0 leading-tight font-display">
                      {player.name}
                    </h1>
                    <p className="text-sm text-primary font-bold m-0 mt-1 uppercase tracking-wider">
                      {player.positions.join(", ")}
                    </p>
                    <p className="text-sm text-muted-foreground m-0 mt-0.5">
                      {player.age} years · {footLabel} foot
                    </p>
                    <p className="text-sm text-primary/80 mt-2 font-semibold">
                      {player.profile.archetype}
                    </p>
                  </div>
                </div>
              </div>
              <div className="p-5">
                <p className="text-sm text-muted-foreground leading-relaxed m-0">
                  {player.profile.summary}
                </p>
              </div>
            </div>

            {player.profile.traits.length > 0 && (
              <div className="card-arcade rounded-xl overflow-hidden">
                <div className="px-3 py-2 border-b border-border bg-secondary/30">
                  <h3 className="text-xs font-bold text-foreground uppercase tracking-wider m-0">
                    Traits
                  </h3>
                </div>
                <div className="p-3 flex flex-wrap gap-2">
                  {player.profile.traits.map((trait) => (
                    <span
                      key={trait}
                      className="text-xs px-2.5 py-1 rounded-md bg-primary/20 text-primary border border-primary/30"
                    >
                      {trait}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 grid grid-cols-3 gap-3">
            {ATTRIBUTE_GROUPS.map((group) => (
              <AttributeBlock key={group.title} title={group.title} ids={group.ids} stats={stats} />
            ))}
          </div>

          <div className="lg:col-span-3 space-y-4">
            <div className="card-arcade rounded-xl overflow-hidden">
              <div className="px-3 py-2 border-b border-border bg-secondary/30">
                <h3 className="text-xs font-bold text-foreground uppercase tracking-wider m-0">
                  Positions
                </h3>
              </div>
              <div className="p-3">
                <ul className="flex flex-wrap gap-2 list-none p-0 m-0">
                  {player.positions.map((pos) => (
                    <li
                      key={pos}
                      className="text-xs px-2.5 py-1 rounded-md bg-muted text-foreground"
                    >
                      {pos}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <AttributeLabelsPanel />
          </div>
        </div>
      </div>
    </div>
  );
}
