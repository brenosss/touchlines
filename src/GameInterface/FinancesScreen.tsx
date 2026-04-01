import { useState, useEffect, useMemo } from "react";
import {
  Wallet, TrendingUp, TrendingDown, Users as UsersIcon,
  Tv, Handshake, Building2, ArrowLeftRight,
  AlertTriangle, CreditCard, Save, MapPin, Users, Expand,
} from "lucide-react";
import { TopNavigation } from "@/GameInterface/Components/TopNavigation";
import { StatusBar } from "@/GameInterface/Components/StatusBar";
import { PageHeadline } from "@/GameInterface/Components/PageHeadline";
import { useGameSave } from "@/GameInterface/GameSaveProvider";
import type { GameSession } from "@/GameInterface/gameSession";
import type { Squad, RosterPlayer, LeagueData, LeagueTeam } from "@/types/playerTypes";
import type { Fixture } from "@/types/calendarTypes";
import { Player } from "@/Domain/Player";

// ── Salary estimation ────────────────────────────────────────────────────────

function estimateWeeklyWage(p: RosterPlayer): number {
  const rating = Player.weightedScore(p.stats, p.positions[0] ?? "CM");
  return Math.round(Math.pow(rating, 2.2) * 50);
}

function calcWeeklyPlayerSalary(players: RosterPlayer[]): number {
  return players.reduce((sum, p) => sum + estimateWeeklyWage(p), 0);
}

// ── Attendance formula ───────────────────────────────────────────────────────

const TICKET_PRICE = 25;

/** Form score: W=1, D=0.5, L=0, over last 5 games → 0..1 */
function formScore(form: ("W" | "D" | "L")[]): number {
  if (!form.length) return 0.5;
  const pts = form.reduce((s, r) => s + (r === "W" ? 1 : r === "D" ? 0.5 : 0), 0);
  return pts / 5;
}

/** Position score: 1st=1.0, last=0.0 */
function positionScore(pos: number, total: number): number {
  if (total <= 1) return 1;
  return 1 - (pos - 1) / (total - 1);
}

/**
 * Followers score using log10 scale:
 * 1K → 0, 100M → 1  (maps [3, 8] on log10 → [0, 1])
 */
function followersScore(followers: number): number {
  const log = Math.log10(Math.max(followers, 1_000));
  return Math.min(Math.max((log - 3) / (8 - 3), 0), 1);
}

interface AttendanceEstimate {
  homeCount: number;
  awayCount: number;
  total: number;
  fillPct: number;
  homeFillPct: number;
  formFactor: number;
  positionFactor: number;
  followersFactor: number;
}

/**
 * Home fans: weighted combination of form, position, followers → up to 75% of capacity.
 * Away fans: up to 20% of capacity scaled by away followers (avg league followers used when no specific opponent).
 */
function computeAttendance(
  form: ("W" | "D" | "L")[],
  position: number,
  totalTeams: number,
  homeFollowers: number,
  capacity: number,
  awayFollowers: number,
): AttendanceEstimate {
  const HOME_MIN = 0.20;
  const HOME_MAX = 0.75;

  const ff = formScore(form);
  const pf = positionScore(position, totalTeams);
  const folf = followersScore(homeFollowers);

  const combined = ff * 0.35 + pf * 0.35 + folf * 0.30;
  const homePct = HOME_MIN + combined * (HOME_MAX - HOME_MIN);
  const awayPct = followersScore(awayFollowers) * 0.20;

  const homeCount = Math.round(capacity * homePct);
  const awayCount = Math.round(capacity * awayPct);
  const total = Math.min(homeCount + awayCount, capacity);

  return {
    homeCount,
    awayCount,
    total,
    fillPct: total / capacity,
    homeFillPct: homePct,
    formFactor: ff,
    positionFactor: pf,
    followersFactor: folf,
  };
}

/** Compute standings from fixtures (same logic as LeagueTableScreen) */
function computeStandings(
  base: LeagueTeam[],
  fixtures: Fixture[],
  leagueSlug: string,
): Array<LeagueTeam & { pts: number; form: ("W" | "D" | "L")[] }> {
  const played = fixtures.filter(
    (f) => f.competition === leagueSlug && f.played && f.result,
  );

  type Acc = { pts: number; results: ("W" | "D" | "L")[] };
  const acc = new Map<string, Acc>();
  for (const row of base) acc.set(row.squadId, { pts: 0, results: [] });

  for (const f of played.sort((a, b) => a.date.localeCompare(b.date))) {
    const h = acc.get(f.home);
    const a = acc.get(f.away);
    if (!h || !a || !f.result) continue;
    if (f.result.home > f.result.away) {
      h.pts += 3; h.results.push("W"); a.results.push("L");
    } else if (f.result.home < f.result.away) {
      a.pts += 3; h.results.push("L"); a.results.push("W");
    } else {
      h.pts += 1; a.pts += 1; h.results.push("D"); a.results.push("D");
    }
  }

  return base
    .map((row) => {
      const s = acc.get(row.squadId)!;
      return { ...row, pts: s.pts, form: s.results.slice(-5) as ("W" | "D" | "L")[] };
    })
    .sort((a, b) => b.pts - a.pts);
}

// ── Data shape ───────────────────────────────────────────────────────────────

interface FinanceData {
  balance: number;
  transferBudget: number;
  wagesBudget: number;
  followers: number;
  broadcasting: number;
  weeklyCommercial: number;
  weeklyPlayerSalary: number;
  weeklyOperational: number;
  weeklyPL: number;
  profitHistory: { week: string; revenue: number; expenses: number; profit: number }[];
}

function buildFinanceData(session: GameSession, squad: Squad | null): FinanceData {
  const fin = squad?.finances;
  const players = squad?.players ?? [];
  const weeklyPlayerSalary = calcWeeklyPlayerSalary(players);
  const weeklyCommercial = Math.round((fin?.commercial ?? 0) / 52);
  const weeklyOperational = Math.round(weeklyPlayerSalary * 0.1);
  const weeklyPL = weeklyCommercial - weeklyPlayerSalary - weeklyOperational;

  const history: FinanceData["profitHistory"] = [];
  for (let i = 1; i <= 8; i++) {
    const revJitter = 1 + Math.sin(i * 1.3) * 0.08;
    const expJitter = 1 + Math.cos(i * 0.9) * 0.06;
    history.push({
      week: `W${i}`,
      revenue: Math.round(weeklyCommercial * revJitter),
      expenses: Math.round((weeklyPlayerSalary + weeklyOperational) * expJitter),
      profit: Math.round(weeklyPL),
    });
  }

  return {
    balance: session.clubMoney,
    transferBudget: fin?.transferBudget ?? 0,
    wagesBudget: fin?.wagesBudget ?? 0,
    followers: fin?.followers ?? 0,
    broadcasting: fin?.broadcasting ?? 0,
    weeklyCommercial,
    weeklyPlayerSalary,
    weeklyOperational,
    weeklyPL,
    profitHistory: history,
  };
}

// ── Formatting ───────────────────────────────────────────────────────────────

function formatCurrency(value: number) {
  if (Math.abs(value) >= 1_000_000) return `€${(value / 1_000_000).toFixed(1)}M`;
  if (Math.abs(value) >= 1_000) return `€${(value / 1_000).toFixed(0)}K`;
  return `€${value}`;
}

function formatNumber(value: number) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(0)}K`;
  return value.toString();
}

// ── Screen ───────────────────────────────────────────────────────────────────

export function FinancesScreen() {
  const { session, squad, loading: saveLoading, refresh, fixtures } = useGameSave();

  const [budgetSplit, setBudgetSplit] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [leagues, setLeagues] = useState<LeagueData[]>([]);

  useEffect(() => {
    if (!saveLoading && !session) window.location.href = "/new-game";
  }, [saveLoading, session]);

  useEffect(() => {
    fetch("/api/leagues")
      .then((r) => r.json())
      .then((d: LeagueData[]) => setLeagues(d))
      .catch(() => {});
  }, []);

  const data = useMemo(
    () => (session ? buildFinanceData(session, squad) : null),
    [session, squad],
  );

  useEffect(() => {
    if (data && budgetSplit === null) {
      // Default: 60% wages, 40% transfers
      const pct = data.balance > 0 && data.wagesBudget > 0
        ? Math.round((data.wagesBudget / data.balance) * 100)
        : 60;
      setBudgetSplit(Math.min(90, Math.max(10, pct)));
    }
  }, [data, budgetSplit]);

  // ── Standings + attendance ──────────────────────────────────────────────

  const attendance = useMemo((): AttendanceEstimate | null => {
    if (!session || !squad) return null;
    const capacity = squad.venue?.capacity ?? 0;
    if (!capacity) return null;

    const leagueEntry = leagues.find((l) => l.slug === session.leagueSlug);
    if (!leagueEntry) return null;

    const standings = computeStandings(leagueEntry.standings, fixtures, session.leagueSlug);
    const myRow = standings.find((r) => r.squadId === squad.id);
    if (!myRow) return null;

    const position = standings.indexOf(myRow) + 1;
    const totalTeams = standings.length;
    const form = myRow.form;
    const homeFollowers = squad.finances?.followers ?? 0;

    // Average away followers across the league as a proxy for a typical opponent
    const leagueAvgFollowers = standings.length > 1
      ? Math.round(standings.reduce((s) => s + homeFollowers, 0) / standings.length)
      : homeFollowers * 0.5;

    return computeAttendance(form, position, totalTeams, homeFollowers, capacity, leagueAvgFollowers);
  }, [session, squad, leagues, fixtures]);

  if (saveLoading || !session || !data || budgetSplit === null) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-muted-foreground text-sm">Loading...</p>
      </div>
    );
  }

  const totalPool = data.balance;
  const draftWages = Math.round((budgetSplit / 100) * totalPool);
  const draftTransfer = totalPool - draftWages;

  const weeklyPL = data.weeklyPL;
  const wageRatio = data.weeklyCommercial > 0 ? (data.weeklyPlayerSalary / data.weeklyCommercial) * 100 : 0;

  const warnings = generateWarnings({ balance: data.balance, weeklyProfitLoss: weeklyPL, wageRatio });

  async function saveBudget() {
    if (!session) return;
    setSaving(true);
    try {
      await fetch(
        `/api/saves/${session.saveId}/squad/${session.leagueSlug}/${session.clubSlug}`,
        {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            finances: { wagesBudget: draftWages, transferBudget: draftTransfer },
          }),
        },
      );
      await refresh();
    } finally {
      setSaving(false);
    }
  }

  const budgetChanged = draftWages !== data.wagesBudget;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <TopNavigation />

      <main className="flex-1 p-4 lg:p-6 overflow-auto">
        <div className="max-w-7xl mx-auto space-y-6">
          <PageHeadline backHref="/dashboard">
            Club <span className="text-primary">Finances</span>
          </PageHeadline>

          {/* Overview */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <OverviewCard
              icon={Wallet}
              iconBg="bg-primary/20"
              iconColor="text-primary"
              label="Balance"
              value={formatCurrency(data.balance)}
              valueColor={data.balance >= 0 ? "text-primary" : "text-red-400"}
            />
            <OverviewCard
              icon={ArrowLeftRight}
              iconBg="bg-yellow-500/20"
              iconColor="text-yellow-400"
              label="Transfer Budget"
              value={formatCurrency(data.transferBudget)}
              valueColor="text-yellow-400"
            />
            <OverviewCard
              icon={weeklyPL >= 0 ? TrendingUp : TrendingDown}
              iconBg={weeklyPL >= 0 ? "bg-emerald-500/20" : "bg-red-500/20"}
              iconColor={weeklyPL >= 0 ? "text-emerald-400" : "text-red-400"}
              label="Est. Weekly P/L"
              value={`${weeklyPL >= 0 ? "+" : ""}${formatCurrency(weeklyPL)}`}
              valueColor={weeklyPL >= 0 ? "text-emerald-400" : "text-red-400"}
            />
            <div className="card-arcade rounded-xl p-4">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-8 h-8 rounded-lg bg-blue-500/20 flex items-center justify-center">
                  <UsersIcon className="w-4 h-4 text-blue-400" />
                </div>
                <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Followers</span>
              </div>
              <p className="text-2xl font-black font-display text-foreground m-0">{formatNumber(data.followers)}</p>
            </div>
          </div>

          {/* Revenue / Expenses / Budget Slider */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <RevenueBreakdown
              broadcasting={data.broadcasting}
              weeklyCommercial={data.weeklyCommercial}
            />
            <ExpensesBreakdown
              weeklyPlayerSalary={data.weeklyPlayerSalary}
              weeklyOperational={data.weeklyOperational}
              wagesBudget={data.wagesBudget}
            />
            <BudgetSlider
              totalPool={totalPool}
              wagesPct={budgetSplit}
              draftWages={draftWages}
              draftTransfer={draftTransfer}
              changed={budgetChanged}
              saving={saving}
              onChange={setBudgetSplit}
              onSave={saveBudget}
            />
          </div>

          {/* Chart / Venue */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">
              <ProfitChart data={data.profitHistory} />
            </div>
            <VenueCard venue={squad?.venue} attendance={attendance} />
          </div>

          {warnings.length > 0 && <FinanceWarnings warnings={warnings} />}
        </div>
      </main>

      <StatusBar />
    </div>
  );
}

// ── Sub-components ───────────────────────────────────────────────────────────

function OverviewCard({
  icon: Icon, iconBg, iconColor, label, value, valueColor,
}: {
  icon: typeof Wallet; iconBg: string; iconColor: string;
  label: string; value: string; valueColor: string;
}) {
  return (
    <div className="card-arcade rounded-xl p-4">
      <div className="flex items-center gap-2 mb-2">
        <div className={`w-8 h-8 rounded-lg ${iconBg} flex items-center justify-center`}>
          <Icon className={`w-4 h-4 ${iconColor}`} />
        </div>
        <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">{label}</span>
      </div>
      <p className={`text-2xl font-black font-display ${valueColor} m-0`}>{value}</p>
    </div>
  );
}

function RevenueBreakdown({ broadcasting, weeklyCommercial }: { broadcasting: number; weeklyCommercial: number }) {
  const maxBar = Math.max(broadcasting, weeklyCommercial, 1);
  return (
    <div className="card-arcade rounded-xl p-4">
      <h3 className="text-sm font-bold font-display uppercase tracking-wider text-primary mb-4">Revenue</h3>
      <div className="space-y-4">
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded bg-blue-500/20 flex items-center justify-center">
                <Tv className="w-3 h-3 text-blue-400" />
              </div>
              <div>
                <span className="text-xs text-muted-foreground">Broadcasting</span>
                <span className="text-[10px] text-muted-foreground/60 ml-1">(season payment)</span>
              </div>
            </div>
            <span className="text-sm font-semibold text-foreground">{formatCurrency(broadcasting)}</span>
          </div>
          <div className="h-1.5 bg-muted rounded-full overflow-hidden">
            <div className="h-full bg-blue-500 rounded-full" style={{ width: `${(broadcasting / maxBar) * 100}%` }} />
          </div>
        </div>
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded bg-purple-500/20 flex items-center justify-center">
                <Handshake className="w-3 h-3 text-purple-400" />
              </div>
              <div>
                <span className="text-xs text-muted-foreground">Commercial</span>
                <span className="text-[10px] text-muted-foreground/60 ml-1">/week</span>
              </div>
            </div>
            <span className="text-sm font-semibold text-foreground">{formatCurrency(weeklyCommercial)}</span>
          </div>
          <div className="h-1.5 bg-muted rounded-full overflow-hidden">
            <div className="h-full bg-purple-500 rounded-full" style={{ width: `${(weeklyCommercial / maxBar) * 100}%` }} />
          </div>
        </div>
      </div>
      <div className="mt-4 pt-3 border-t border-border flex items-center justify-between">
        <span className="text-xs text-muted-foreground uppercase tracking-wider">Weekly incoming</span>
        <span className="text-lg font-black font-display text-emerald-400">{formatCurrency(weeklyCommercial)}</span>
      </div>
    </div>
  );
}

function ExpensesBreakdown({
  weeklyPlayerSalary, weeklyOperational, wagesBudget,
}: {
  weeklyPlayerSalary: number; weeklyOperational: number; wagesBudget: number;
}) {
  const total = weeklyPlayerSalary + weeklyOperational;
  const weeklyWagesBudget = Math.round(wagesBudget / 52);
  const budgetUsed = weeklyWagesBudget > 0 ? Math.min(100, (weeklyPlayerSalary / weeklyWagesBudget) * 100) : 0;
  const overBudget = weeklyPlayerSalary > weeklyWagesBudget;

  const items = [
    { label: "Player Salaries", amount: weeklyPlayerSalary, icon: Users, color: "bg-red-500" },
    { label: "Operational (10%)", amount: weeklyOperational, icon: Building2, color: "bg-orange-500" },
  ];
  const maxAmt = Math.max(weeklyPlayerSalary, weeklyOperational, 1);

  return (
    <div className="card-arcade rounded-xl p-4">
      <h3 className="text-sm font-bold font-display uppercase tracking-wider text-red-400 mb-4">Weekly Expenses</h3>
      <div className="space-y-4">
        {items.map((item) => {
          const Icon = item.icon;
          const pct = (item.amount / maxAmt) * 100;
          return (
            <div key={item.label}>
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-2">
                  <div className={`w-6 h-6 rounded ${item.color}/20 flex items-center justify-center`}>
                    <Icon className={`w-3 h-3 ${item.color.replace("bg-", "text-")}`} />
                  </div>
                  <span className="text-xs text-muted-foreground">{item.label}</span>
                </div>
                <span className="text-sm font-semibold text-foreground">{formatCurrency(item.amount)}</span>
              </div>
              <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                <div className={`h-full ${item.color} rounded-full`} style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}

        <div className="pt-1">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs text-muted-foreground">Wages budget usage</span>
            <span className={`text-xs font-semibold ${overBudget ? "text-red-400" : "text-emerald-400"}`}>
              {budgetUsed.toFixed(0)}%
            </span>
          </div>
          <div className="h-1.5 bg-muted rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full ${overBudget ? "bg-red-500" : "bg-emerald-500"}`}
              style={{ width: `${Math.min(100, budgetUsed)}%` }}
            />
          </div>
          <p className="text-[10px] text-muted-foreground mt-1">Weekly budget: {formatCurrency(weeklyWagesBudget)}</p>
        </div>
      </div>

      <div className="mt-4 pt-3 border-t border-border flex items-center justify-between">
        <span className="text-xs text-muted-foreground uppercase tracking-wider">Total</span>
        <span className="text-lg font-black font-display text-red-400">{formatCurrency(total)}</span>
      </div>
    </div>
  );
}

function BudgetSlider({
  totalPool, wagesPct, draftWages, draftTransfer,
  changed, saving, onChange, onSave,
}: {
  totalPool: number; wagesPct: number;
  draftWages: number; draftTransfer: number;
  changed: boolean; saving: boolean;
  onChange: (pct: number) => void;
  onSave: () => void;
}) {
  return (
    <div className="card-arcade rounded-xl p-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-bold font-display uppercase tracking-wider text-primary">Budget Allocation</h3>
        {changed && (
          <button
            onClick={onSave}
            disabled={saving}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/80 disabled:opacity-50 transition-colors"
          >
            <Save className="w-3 h-3" />
            {saving ? "Saving…" : "Save"}
          </button>
        )}
      </div>

      <p className="text-xs text-muted-foreground mb-4">
        Allocate your current balance between wages and transfer funds.
      </p>

      <div className="space-y-3 mb-6">
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">Wages</span>
          <span className="text-sm font-bold text-foreground">{formatCurrency(draftWages)}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">Transfers</span>
          <span className="text-sm font-bold text-yellow-400">{formatCurrency(draftTransfer)}</span>
        </div>
      </div>

      <div className="mb-3">
        <input
          type="range"
          min={10}
          max={90}
          value={wagesPct}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-full accent-primary cursor-pointer"
        />
        <div className="flex justify-between text-[10px] text-muted-foreground mt-0.5">
          <span>← More transfers</span>
          <span>More wages →</span>
        </div>
      </div>

      <div className="flex items-center gap-3 mt-2">
        <div className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded-sm bg-red-500/60" />
          <span className="text-[10px] text-muted-foreground">Wages {wagesPct}%</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded-sm bg-yellow-500/60" />
          <span className="text-[10px] text-muted-foreground">Transfers {100 - wagesPct}%</span>
        </div>
      </div>

      <div className="mt-4 pt-3 border-t border-border flex items-center justify-between">
        <span className="text-xs text-muted-foreground uppercase tracking-wider">Balance</span>
        <span className="text-lg font-black font-display text-foreground">{formatCurrency(totalPool)}</span>
      </div>
    </div>
  );
}

function ProfitChart({ data }: { data: { week: string; revenue: number; expenses: number; profit: number }[] }) {
  const maxRevenue = Math.max(...data.map((d) => d.revenue), 1);
  return (
    <div className="card-arcade rounded-xl p-4 h-full">
      <h3 className="text-sm font-bold font-display uppercase tracking-wider text-primary mb-4">
        Est. Weekly Revenue
      </h3>
      <div className="flex items-end gap-2 h-48">
        {data.map((d) => {
          const revH = (d.revenue / maxRevenue) * 100;
          const profH = (Math.abs(d.profit) / maxRevenue) * 100;
          return (
            <div key={d.week} className="flex-1 flex flex-col items-center gap-1">
              <div className="w-full flex items-end gap-0.5 flex-1">
                <div className="relative flex-1 flex items-end justify-center group">
                  <div className="w-full bg-emerald-500/30 rounded-t" style={{ height: `${revH}%` }} />
                  <div className="absolute bottom-full mb-1 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                    <div className="bg-card border border-border rounded-lg px-2 py-1 text-[10px] whitespace-nowrap shadow-lg">
                      <span className="text-emerald-400">Rev: {formatCurrency(d.revenue)}</span>
                    </div>
                  </div>
                </div>
                <div className="relative flex-1 flex items-end justify-center group">
                  <div
                    className={`w-full rounded-t ${d.profit >= 0 ? "bg-blue-500/40" : "bg-red-500/40"}`}
                    style={{ height: `${profH}%` }}
                  />
                  <div className="absolute bottom-full mb-1 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                    <div className="bg-card border border-border rounded-lg px-2 py-1 text-[10px] whitespace-nowrap shadow-lg">
                      <span className={d.profit >= 0 ? "text-blue-400" : "text-red-400"}>
                        P/L: {d.profit >= 0 ? "+" : ""}{formatCurrency(d.profit)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
              <span className="text-[10px] text-muted-foreground">{d.week}</span>
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-center gap-6 mt-3 pt-2 border-t border-border/30">
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-3 rounded bg-emerald-500/30" />
          <span className="text-[10px] text-muted-foreground">Revenue</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-3 rounded bg-blue-500/40" />
          <span className="text-[10px] text-muted-foreground">Profit</span>
        </div>
      </div>
    </div>
  );
}

function FactorBar({ label, value }: { label: string; value: number }) {
  const pct = Math.round(value * 100);
  const color = pct >= 70 ? "bg-emerald-500" : pct >= 40 ? "bg-yellow-500" : "bg-red-500";
  return (
    <div>
      <div className="mb-1">
        <span className="text-[10px] text-muted-foreground">{label}</span>
      </div>
      <div className="h-1 bg-muted rounded-full overflow-hidden">
        <div className={`h-full ${color} rounded-full`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function VenueCard({
  venue, attendance,
}: {
  venue?: { name: string; city: string; capacity: number; surface?: string };
  attendance: AttendanceEstimate | null;
}) {
  if (!venue) {
    return (
      <div className="card-arcade rounded-xl p-4 flex items-center justify-center">
        <p className="text-xs text-muted-foreground">No stadium data</p>
      </div>
    );
  }

  const fillPct = attendance ? Math.round(attendance.fillPct * 100) : null;
  const fillColor = fillPct == null ? "text-muted-foreground"
    : fillPct >= 70 ? "text-emerald-400"
    : fillPct >= 45 ? "text-yellow-400"
    : "text-red-400";
  const barColor = fillPct == null ? "bg-muted"
    : fillPct >= 70 ? "bg-emerald-500"
    : fillPct >= 45 ? "bg-yellow-500"
    : "bg-red-500";

  const matchRevenue = attendance
    ? formatCurrency(attendance.total * TICKET_PRICE)
    : "—";

  return (
    <div className="card-arcade rounded-xl p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-bold font-display uppercase tracking-wider text-primary flex items-center gap-2">
          <Building2 className="w-4 h-4" />
          Stadium
        </h3>
        <div className="group relative">
          <button
            disabled
            className="flex items-center gap-1 px-2 py-1 rounded-lg border border-white/10 text-[10px] text-muted-foreground opacity-50 cursor-not-allowed"
          >
            <Expand className="w-3 h-3" />
            Expand
          </button>
          <div className="absolute right-0 top-7 w-28 px-2 py-1.5 bg-card border border-border rounded-lg text-[10px] text-muted-foreground opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-10 pointer-events-none">
            Coming soon
          </div>
        </div>
      </div>

      {/* Name + city */}
      <p className="text-base font-bold text-foreground leading-tight mb-0.5">{venue.name}</p>
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-3">
        <MapPin className="w-3 h-3 shrink-0" />
        <span>{venue.city}</span>
      </div>

      {/* Capacity + surface */}
      <div className="grid grid-cols-2 gap-2 mb-4">
        <div className="p-2.5 bg-muted/40 rounded-lg">
          <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">Capacity</p>
          <p className="text-base font-black font-display text-foreground">{venue.capacity.toLocaleString()}</p>
        </div>
        <div className="p-2.5 bg-muted/40 rounded-lg">
          <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">Ticket</p>
          <p className="text-base font-black font-display text-foreground">€{TICKET_PRICE}</p>
        </div>
      </div>

      {/* Attendance estimate */}
      {attendance ? (
        <div className="pt-3 border-t border-border space-y-3">
          {/* Fill bar */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs text-muted-foreground">Est. Attendance next game</span>
              <span className={`text-sm font-black font-display ${fillColor}`}>
                {formatNumber(attendance.total)} <span className="text-[10px] font-normal">({fillPct}%)</span>
              </span>
            </div>
            <div className="h-2 bg-muted rounded-full overflow-hidden">
              <div className={`h-full ${barColor} rounded-full`} style={{ width: `${fillPct}%` }} />
            </div>
            <div className="flex justify-between text-[10px] text-muted-foreground mt-1">
              <span>Home ~{formatNumber(attendance.homeCount)}</span>
              <span>Away ~{formatNumber(attendance.awayCount)}</span>
            </div>
          </div>

          {/* Factor bars */}
          <div className="space-y-1.5">
            <FactorBar label="Form (last 5)" value={attendance.formFactor} />
            <FactorBar label="League position" value={attendance.positionFactor} />
            <FactorBar label="Fan base" value={attendance.followersFactor} />
          </div>

          {/* Match revenue estimate */}
          <div className="flex items-center justify-between pt-1 border-t border-border/50">
            <span className="text-[10px] text-muted-foreground uppercase tracking-wider">Match revenue est.</span>
            <span className="text-xs font-bold text-emerald-400">{matchRevenue}</span>
          </div>
        </div>
      ) : (
        <div className="pt-3 border-t border-border">
          <p className="text-[10px] text-muted-foreground">Play matches to see attendance estimate.</p>
        </div>
      )}
    </div>
  );
}

// ── Warnings ─────────────────────────────────────────────────────────────────

interface Warning {
  id: string;
  type: "danger" | "warning" | "info";
  title: string;
  message: string;
  icon: typeof AlertTriangle;
}

function generateWarnings(d: {
  balance: number;
  weeklyProfitLoss: number;
  wageRatio: number;
}): Warning[] {
  const out: Warning[] = [];

  if (d.balance < 0) {
    out.push({
      id: "negative-balance",
      type: "danger",
      title: "Negative Balance",
      message: "Your club is in debt. Consider selling players or reducing expenses.",
      icon: CreditCard,
    });
  }

  if (d.weeklyProfitLoss < -500_000) {
    out.push({
      id: "heavy-losses",
      type: "danger",
      title: "Heavy Estimated Losses",
      message: "Projected weekly losses are significant. Review your squad's wage bill.",
      icon: TrendingDown,
    });
  } else if (d.weeklyProfitLoss < 0) {
    out.push({
      id: "weekly-loss",
      type: "warning",
      title: "Estimated Weekly Loss",
      message: "Expenses exceed revenue projections. Monitor closely.",
      icon: TrendingDown,
    });
  }

  if (d.wageRatio > 80) {
    out.push({
      id: "high-wages",
      type: "warning",
      title: "High Wage Bill",
      message: `Player salaries are ${d.wageRatio.toFixed(0)}% of annual revenue. Consider offloading expensive players.`,
      icon: UsersIcon,
    });
  }

  return out;
}

function FinanceWarnings({ warnings }: { warnings: Warning[] }) {
  const styles: Record<Warning["type"], { border: string; icon: string }> = {
    danger: { border: "border-red-500/50 bg-red-500/10", icon: "text-red-400" },
    warning: { border: "border-yellow-500/50 bg-yellow-500/10", icon: "text-yellow-400" },
    info: { border: "border-blue-500/50 bg-blue-500/10", icon: "text-blue-400" },
  };
  return (
    <div className="card-arcade rounded-xl p-4">
      <h3 className="text-sm font-bold font-display uppercase tracking-wider text-yellow-400 flex items-center gap-2 mb-4">
        <AlertTriangle className="w-4 h-4" />
        Financial Alerts
      </h3>
      <div className="space-y-2">
        {warnings.map((w) => {
          const Icon = w.icon;
          const s = styles[w.type];
          return (
            <div key={w.id} className={`flex items-start gap-3 p-3 rounded-lg border ${s.border}`}>
              <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${s.icon}`} />
              <div>
                <p className="text-sm font-semibold text-foreground m-0">{w.title}</p>
                <p className="text-xs text-muted-foreground mt-0.5 m-0">{w.message}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
