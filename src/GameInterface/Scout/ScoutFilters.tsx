import { Search, RotateCcw, ChevronDown, Check } from "lucide-react";
import { Listbox, ListboxButton, ListboxOption, ListboxOptions } from "@headlessui/react";

export interface ScoutFilterState {
  name: string;
  position: string;
  minAge: number;
  maxAge: number;
  minAvg: number;
  maxAvg: number;
  minSalary: number;
  maxSalary: number;
  phase: string;
  training: string;
  moral: string;
}

const positions = ["all", "GK", "LB", "RB", "CB", "CDM", "DM", "CM", "AM", "LM", "RM", "LW", "RW", "CF", "ST"];

const statusOptions = [
  { value: "all", label: "Any" },
  { value: "1", label: "Bad" },
  { value: "2", label: "Poor" },
  { value: "3", label: "OK" },
  { value: "4", label: "Good" },
  { value: "5", label: "Top" },
];

const inputClass =
  "w-full bg-input border border-border rounded-lg px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all";

function FilterListbox({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  const selected = options.find((o) => o.value === value) ?? options[0]!;

  return (
    <div>
      <span className="block text-xs text-muted-foreground mb-2 font-semibold uppercase tracking-wider">
        {label}
      </span>
      <Listbox value={value} onChange={onChange}>
        <div className="relative">
          <ListboxButton className={`${inputClass} flex items-center justify-between cursor-pointer`}>
            <span>{selected.label}</span>
            <ChevronDown className="w-4 h-4 text-muted-foreground" />
          </ListboxButton>
          <ListboxOptions className="absolute z-50 mt-1 w-full max-h-60 overflow-auto rounded-lg bg-card border border-border shadow-xl py-1 text-sm focus:outline-none">
            {options.map((opt) => (
              <ListboxOption
                key={opt.value}
                value={opt.value}
                className="group flex items-center justify-between px-3 py-2 cursor-pointer transition-colors data-[focus]:bg-primary/10 data-[selected]:text-primary"
              >
                <span className="font-medium">{opt.label}</span>
                <Check className="w-4 h-4 opacity-0 group-data-[selected]:opacity-100 text-primary" />
              </ListboxOption>
            ))}
          </ListboxOptions>
        </div>
      </Listbox>
    </div>
  );
}

export function ScoutFilters({
  filters,
  setFilters,
}: {
  filters: ScoutFilterState;
  setFilters: (f: ScoutFilterState) => void;
}) {
  const handleReset = () => {
    setFilters({
      name: "",
      position: "all",
      minAge: 16,
      maxAge: 40,
      minAvg: 0,
      maxAvg: 10,
      minSalary: 0,
      maxSalary: 100000,
      phase: "all",
      training: "all",
      moral: "all",
    });
  };

  const positionOptions = positions.map((p) => ({
    value: p,
    label: p === "all" ? "All Positions" : p,
  }));

  return (
    <div className="card-arcade rounded-xl p-5">
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-sm font-black text-foreground font-display uppercase tracking-wider m-0">
          Search Filters
        </h2>
        <button
          onClick={handleReset}
          className="flex items-center gap-2 text-xs text-muted-foreground hover:text-primary transition-colors font-semibold uppercase tracking-wider cursor-pointer bg-transparent border-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
        {/* Name Search */}
        <div className="col-span-2">
          <label className="block text-xs text-muted-foreground mb-2 font-semibold uppercase tracking-wider">
            Player Name
          </label>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              value={filters.name}
              onChange={(e) => setFilters({ ...filters, name: e.target.value })}
              placeholder="Search by name..."
              className={`${inputClass} pl-10`}
            />
          </div>
        </div>

        {/* Position */}
        <FilterListbox
          label="Position"
          value={filters.position}
          onChange={(v) => setFilters({ ...filters, position: v })}
          options={positionOptions}
        />

        {/* Age Range */}
        <div>
          <label className="block text-xs text-muted-foreground mb-2 font-semibold uppercase tracking-wider">
            Age Range
          </label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={16}
              max={45}
              value={filters.minAge}
              onChange={(e) => setFilters({ ...filters, minAge: parseInt(e.target.value) || 16 })}
              className={inputClass}
            />
            <span className="text-muted-foreground text-xs font-bold">-</span>
            <input
              type="number"
              min={16}
              max={45}
              value={filters.maxAge}
              onChange={(e) => setFilters({ ...filters, maxAge: parseInt(e.target.value) || 40 })}
              className={inputClass}
            />
          </div>
        </div>

        {/* Avg Skill Range */}
        <div>
          <label className="block text-xs text-muted-foreground mb-2 font-semibold uppercase tracking-wider">
            Avg Skill
          </label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={0}
              max={10}
              step={0.1}
              value={filters.minAvg}
              onChange={(e) => setFilters({ ...filters, minAvg: parseFloat(e.target.value) || 0 })}
              className={inputClass}
            />
            <span className="text-muted-foreground text-xs font-bold">-</span>
            <input
              type="number"
              min={0}
              max={10}
              step={0.1}
              value={filters.maxAvg}
              onChange={(e) => setFilters({ ...filters, maxAvg: parseFloat(e.target.value) || 10 })}
              className={inputClass}
            />
          </div>
        </div>

        {/* Salary Range */}
        <div>
          <label className="block text-xs text-muted-foreground mb-2 font-semibold uppercase tracking-wider">
            Salary Range
          </label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={0}
              value={filters.minSalary}
              onChange={(e) => setFilters({ ...filters, minSalary: parseInt(e.target.value) || 0 })}
              placeholder="Min"
              className={inputClass}
            />
            <span className="text-muted-foreground text-xs font-bold">-</span>
            <input
              type="number"
              min={0}
              value={filters.maxSalary}
              onChange={(e) => setFilters({ ...filters, maxSalary: parseInt(e.target.value) || 100000 })}
              placeholder="Max"
              className={inputClass}
            />
          </div>
        </div>

        {/* Phase */}
        <FilterListbox
          label="Phase"
          value={filters.phase}
          onChange={(v) => setFilters({ ...filters, phase: v })}
          options={statusOptions}
        />

        {/* Training */}
        <FilterListbox
          label="Training"
          value={filters.training}
          onChange={(v) => setFilters({ ...filters, training: v })}
          options={statusOptions}
        />

        {/* Moral */}
        <FilterListbox
          label="Moral"
          value={filters.moral}
          onChange={(v) => setFilters({ ...filters, moral: v })}
          options={statusOptions}
        />
      </div>
    </div>
  );
}
