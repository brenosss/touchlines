import { useState } from "react";
import { ChevronDown, Check, TrendingUp, TrendingDown, Minus, Search } from "lucide-react";
import {
  Combobox,
  ComboboxButton,
  ComboboxInput,
  ComboboxOption,
  ComboboxOptions,
} from "@headlessui/react";
import type { DevStatus } from "@/GameInterface/Development/PlayerProfile";

export interface PlayerOption {
  id:                string;
  name:              string;
  /** Primary position tag e.g. "ST", "CB" */
  position:          string;
  /** Archetype label */
  role:              string;
  developmentStatus: DevStatus;
}

interface PlayerSelectorProps {
  players:    PlayerOption[];
  selectedId: string;
  onSelect:   (id: string) => void;
}

const statusConfig: Record<DevStatus, { icon: typeof TrendingUp; color: string; label: string }> = {
  improving: { icon: TrendingUp,  color: "text-green-400",       label: "Improving" },
  stable:    { icon: Minus,        color: "text-muted-foreground", label: "Stable"    },
  declining: { icon: TrendingDown, color: "text-red-400",          label: "Declining" },
};

export function PlayerSelector({ players, selectedId, onSelect }: PlayerSelectorProps) {
  const [query, setQuery] = useState("");
  const selected = players.find((p) => p.id === selectedId) ?? null;

  const filtered =
    query === ""
      ? players
      : players.filter((p) =>
          `${p.position} ${p.name} ${p.role}`.toLowerCase().includes(query.toLowerCase()),
        );

  if (!selected) return null;

  return (
    <Combobox
      value={selectedId}
      onChange={(id: string | null) => { if (id) onSelect(id); }}
      onClose={() => setQuery("")}
    >
      <div className="relative min-w-[280px]">
        {/* Input row */}
        <div className="flex items-center gap-2 bg-card/50 border border-border/50 hover:border-primary/40 focus-within:border-primary/70 rounded-xl transition-colors px-3">
          <Search className="w-4 h-4 text-muted-foreground shrink-0" />
          <ComboboxInput
            className="flex-1 bg-transparent py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
            displayValue={(id: string) => {
              const p = players.find((x) => x.id === id);
              return p ? `${p.position}  ${p.name}` : "";
            }}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search players…"
          />
          <ComboboxButton className="cursor-pointer p-1">
            <ChevronDown className="w-4 h-4 text-muted-foreground" />
          </ComboboxButton>
        </div>

        {/* Dropdown */}
        <ComboboxOptions className="absolute z-50 mt-1.5 w-full max-h-80 overflow-auto rounded-xl bg-card border border-border/50 shadow-2xl py-1.5 focus:outline-none">
          {filtered.length === 0 && (
            <div className="px-4 py-4 text-sm text-muted-foreground text-center">
              No players match "{query}"
            </div>
          )}

          {filtered.map((player) => {
            const cfg  = statusConfig[player.developmentStatus];
            const Icon = cfg.icon;

            return (
              <ComboboxOption
                key={player.id}
                value={player.id}
                className="group flex items-center gap-3 px-3 py-2.5 cursor-pointer select-none transition-colors data-[focus]:bg-primary/10 data-[selected]:bg-primary/10"
              >
                {/* Position badge */}
                <span className="shrink-0 w-10 text-center text-[10px] font-black uppercase tracking-widest px-1.5 py-1 rounded-md bg-muted/60 text-muted-foreground border border-border/30">
                  {player.position}
                </span>

                {/* Name + status */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-sm text-foreground truncate">
                      {player.name}
                    </span>
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${cfg.color}`} />
                    <span className={`text-[10px] font-medium ${cfg.color}`}>{cfg.label}</span>
                  </div>
                  <span className="text-[11px] text-muted-foreground">{player.role}</span>
                </div>

                <Check className="w-4 h-4 text-primary shrink-0 opacity-0 group-data-[selected]:opacity-100" />
              </ComboboxOption>
            );
          })}
        </ComboboxOptions>
      </div>
    </Combobox>
  );
}
