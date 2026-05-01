import { useState } from "react";
import type { BalanceScenario, PairingMode, Variant } from "@/lab/types";
import { TACTICAL_STYLE_OPTIONS } from "@/types/tacticsTypes";
import type { TacticalStyle } from "@/types/tacticsTypes";
import type { FormationCatalog } from "@/lab/api";
import { VariantEditor } from "@/lab/components/VariantEditor";

interface Props {
  formations: FormationCatalog;
  draft: Partial<BalanceScenario> | null;
  onRun: (scenario: Partial<BalanceScenario>) => void;
}

const FALLBACK_FORMATION = "4-3-3";

const DEFAULT_VARIANT = (id: string, label: string, formation: string): Variant => ({
  id,
  label,
  formation,
  tacticalStyle: "balanced",
  squad: { kind: "uniform", statLevel: 10 },
});

export function ScenarioBuilder({ formations, draft, onRun }: Props) {
  const [name, setName] = useState(draft?.name ?? "");
  const [matchesPerPair, setMatches] = useState<number>(draft?.matchesPerPair ?? 50);
  const [pairing, setPairing] = useState<PairingMode>(draft?.pairing ?? "cartesian-no-self");
  const supported = formations.supported.length > 0 ? formations.supported : [FALLBACK_FORMATION];
  const initialFormation = supported.includes(FALLBACK_FORMATION) ? FALLBACK_FORMATION : supported[0]!;

  const [variantsA, setVariantsA] = useState<Variant[]>(
    draft?.variantsA ?? [DEFAULT_VARIANT("a1", "A1", initialFormation)],
  );
  const [variantsB, setVariantsB] = useState<Variant[]>(
    draft?.variantsB ?? [DEFAULT_VARIANT("b1", "B1", initialFormation)],
  );

  function addVariant(side: "A" | "B") {
    if (side === "A") {
      const idx = variantsA.length + 1;
      setVariantsA([...variantsA, DEFAULT_VARIANT(`a${idx}`, `A${idx}`, initialFormation)]);
    } else {
      const idx = variantsB.length + 1;
      setVariantsB([...variantsB, DEFAULT_VARIANT(`b${idx}`, `B${idx}`, initialFormation)]);
    }
  }

  function removeVariant(side: "A" | "B", id: string) {
    if (side === "A") setVariantsA(variantsA.filter((v) => v.id !== id));
    else setVariantsB(variantsB.filter((v) => v.id !== id));
  }

  function updateVariant(side: "A" | "B", v: Variant) {
    if (side === "A") setVariantsA(variantsA.map((x) => (x.id === v.id ? v : x)));
    else setVariantsB(variantsB.map((x) => (x.id === v.id ? v : x)));
  }

  function applyPreset(preset: "tactics-balance" | "formation-balance") {
    if (preset === "tactics-balance") {
      const styles = TACTICAL_STYLE_OPTIONS.map((o) => o.value);
      const make = (side: "a" | "b") =>
        styles.map<Variant>((s) => ({
          id: `${side}-${s}`,
          label: TACTICAL_STYLE_OPTIONS.find((o) => o.value === s)!.label,
          formation: "4-3-3",
          tacticalStyle: s,
          squad: { kind: "uniform", statLevel: 10 },
        }));
      setName("Tactics balance — 4-3-3, 10/10");
      setVariantsA(make("a"));
      setVariantsB(make("b"));
      setPairing("cartesian-no-self");
      setMatches(100);
    } else if (preset === "formation-balance") {
      // Only supported formations.
      const formationIds = supported;
      const make = (side: "a" | "b") =>
        formationIds.map<Variant>((f) => ({
          id: `${side}-${f}`,
          label: f,
          formation: f,
          tacticalStyle: "balanced" as TacticalStyle,
          squad: { kind: "uniform", statLevel: 10 },
        }));
      setName(`Formation balance — balanced, 10/10`);
      setVariantsA(make("a"));
      setVariantsB(make("b"));
      setPairing("cartesian-no-self");
      setMatches(100);
    }
  }

  // Estimate pair count for the user — mirror runner semantics.
  function isEquivalent(a: Variant, b: Variant): boolean {
    if (a.id === b.id) return true;
    if (a.formation !== b.formation || a.tacticalStyle !== b.tacticalStyle) return false;
    return JSON.stringify(a.squad) === JSON.stringify(b.squad);
  }

  const estPairs = (() => {
    if (pairing === "unordered-no-self") {
      const n = Math.min(variantsA.length, variantsB.length);
      return (n * (n - 1)) / 2;
    }
    let count = variantsA.length * variantsB.length;
    if (pairing === "cartesian-no-self") {
      let dropped = 0;
      for (const a of variantsA) {
        for (const b of variantsB) {
          if (isEquivalent(a, b)) dropped++;
        }
      }
      count -= dropped;
    }
    return count;
  })();

  const totalMatches = estPairs * matchesPerPair;
  const canRun = !!name.trim() && variantsA.length > 0 && variantsB.length > 0 && estPairs > 0;

  return (
    <div className="space-y-6">
      <div className="bg-white/[0.03] border border-white/10 rounded p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Scenario</h2>
          <div className="flex gap-2 text-xs">
            <button
              onClick={() => applyPreset("tactics-balance")}
              className="px-2 py-1 rounded border border-white/10 hover:bg-white/5"
            >
              Preset: tactics
            </button>
            <button
              onClick={() => applyPreset("formation-balance")}
              className="px-2 py-1 rounded border border-white/10 hover:bg-white/5"
            >
              Preset: formations
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <Field label="Name">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Counter vs all formations"
              className="bg-black/40 border border-white/10 rounded px-2 py-1 text-sm w-full"
            />
          </Field>
          <Field label="Matches / pair">
            <input
              type="number"
              min={1}
              value={matchesPerPair}
              onChange={(e) => setMatches(parseInt(e.target.value) || 1)}
              className="bg-black/40 border border-white/10 rounded px-2 py-1 text-sm w-full"
            />
          </Field>
          <Field label="Pairing">
            <select
              value={pairing}
              onChange={(e) => setPairing(e.target.value as PairingMode)}
              className="bg-black/40 border border-white/10 rounded px-2 py-1 text-sm w-full"
            >
              <option value="cartesian">cartesian (A × B)</option>
              <option value="cartesian-no-self">cartesian, skip self-pairs</option>
              <option value="unordered-no-self">unordered, skip self (use when A=B)</option>
            </select>
          </Field>
        </div>

        <div className="text-xs text-white/50">
          Will run <strong className="text-white">{estPairs}</strong> pair
          {estPairs === 1 ? "" : "s"} × {matchesPerPair} matches ={" "}
          <strong className="text-white">{totalMatches}</strong> matches total.
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <VariantList
          title="Side A"
          variants={variantsA}
          formations={formations}
          onAdd={() => addVariant("A")}
          onRemove={(id) => removeVariant("A", id)}
          onUpdate={(v) => updateVariant("A", v)}
        />
        <VariantList
          title="Side B"
          variants={variantsB}
          formations={formations}
          onAdd={() => addVariant("B")}
          onRemove={(id) => removeVariant("B", id)}
          onUpdate={(v) => updateVariant("B", v)}
        />
      </div>

      <div className="flex justify-end">
        <button
          disabled={!canRun}
          onClick={() =>
            onRun({
              name: name.trim(),
              matchesPerPair,
              pairing,
              variantsA,
              variantsB,
            })
          }
          className={[
            "px-4 py-2 rounded font-medium",
            canRun
              ? "bg-emerald-500 hover:bg-emerald-400 text-black"
              : "bg-white/5 text-white/30 cursor-not-allowed",
          ].join(" ")}
        >
          Run scenario
        </button>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-xs text-white/60">
      <span>{label}</span>
      {children}
    </label>
  );
}

function VariantList({
  title,
  variants,
  formations,
  onAdd,
  onRemove,
  onUpdate,
}: {
  title: string;
  variants: Variant[];
  formations: FormationCatalog;
  onAdd: () => void;
  onRemove: (id: string) => void;
  onUpdate: (v: Variant) => void;
}) {
  return (
    <div className="bg-white/[0.03] border border-white/10 rounded p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold">{title}</h3>
        <button
          onClick={onAdd}
          className="text-xs px-2 py-1 rounded border border-white/10 hover:bg-white/5"
        >
          + Add
        </button>
      </div>
      <div className="space-y-2">
        {variants.map((v) => (
          <VariantEditor
            key={v.id}
            variant={v}
            formations={formations}
            onChange={onUpdate}
            onRemove={variants.length > 1 ? () => onRemove(v.id) : undefined}
          />
        ))}
      </div>
    </div>
  );
}
