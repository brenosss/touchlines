import { useState, useEffect, useMemo } from "react";
import {
  Wallet, TrendingUp, TrendingDown, Users as UsersIcon, Star,
  Tv, Ticket, Handshake, ShoppingBag, Trophy,
  Users, UserCog, Building2, GraduationCap, ArrowLeftRight,
  AlertTriangle, CreditCard, Info,
} from "lucide-react";
import { TopNavigation } from "@/GameInterface/Components/TopNavigation";
import { StatusBar } from "@/GameInterface/Components/StatusBar";
import { loadSession } from "@/GameInterface/gameSession";
import type { GameSession } from "@/GameInterface/gameSession";
import type { Squad, RosterPlayer } from "@/types/playerTypes";

interface FinanceData {
  balance: number;
  weeklyPL: number;
  followers: number;
  followersChange: number;
  popularity: number;
  revenue: {
    tvRights: number;
    tickets: number;
    sponsors: number;
    merchandise: number;
    prizes: number;
  };
  expenses: {
    playerSalaries: number;
    staffWages: number;
    stadiumOps: number;
    youthAcademy: number;
    transferFees: number;
  };
  stadiumCapacity: number;
  ticketPrice: number;
  attendanceRate: number;
  profitHistory: { week: string; revenue: number; expenses: number; profit: number }[];
}

function estimatePlayerSalary(p: RosterPlayer): number {
  const avg = Object.values(p.stats).reduce((a, b) => a + b, 0) / Object.values(p.stats).length;
  return Math.round(avg * 800);
}

function buildFinanceData(session: GameSession, squad: Squad | null): FinanceData {
  const players = squad?.players ?? [];
  const weeklyWages = players.reduce((sum, p) => sum + estimatePlayerSalary(p), 0);

  const balance = session.clubMoney;
  const popularity = Math.min(100, Math.max(10, Math.round(balance / 200000)));

  const staffWages = Math.round(weeklyWages * 0.12);
  const stadiumOps = Math.round(weeklyWages * 0.15);
  const youthAcademy = Math.round(weeklyWages * 0.05);

  const tvRights = Math.round(weeklyWages * 0.65);
  const tickets = Math.round(weeklyWages * 0.25);
  const sponsors = Math.round(weeklyWages * 0.22);
  const merchandise = Math.round(weeklyWages * 0.08);
  const prizes = Math.round(weeklyWages * 0.1);

  const totalRevenue = tvRights + tickets + sponsors + merchandise + prizes;
  const totalExpenses = weeklyWages + staffWages + stadiumOps + youthAcademy;
  const weeklyPL = totalRevenue - totalExpenses;

  const history: FinanceData["profitHistory"] = [];
  for (let i = 1; i <= 8; i++) {
    const revJitter = 1 + (Math.sin(i * 1.3) * 0.1);
    const expJitter = 1 + (Math.cos(i * 0.9) * 0.08);
    const rev = Math.round(totalRevenue * revJitter);
    const exp = Math.round(totalExpenses * expJitter);
    history.push({ week: `W${i}`, revenue: rev, expenses: exp, profit: rev - exp });
  }

  return {
    balance,
    weeklyPL,
    followers: Math.round(popularity * 15000),
    followersChange: weeklyPL > 0 ? 2.5 : -1.2,
    popularity,
    revenue: { tvRights, tickets, sponsors, merchandise, prizes },
    expenses: {
      playerSalaries: weeklyWages,
      staffWages,
      stadiumOps,
      youthAcademy,
      transferFees: 0,
    },
    stadiumCapacity: 50000,
    ticketPrice: 35,
    attendanceRate: Math.min(98, Math.max(40, popularity + 15)),
    profitHistory: history,
  };
}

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

function formatShort(value: number) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(0)}K`;
  return value.toString();
}

export function FinancesScreen() {
  const [session, setSession] = useState<GameSession | null>(null);
  const [squad, setSquad] = useState<Squad | null>(null);
  const [ticketPrice, setTicketPrice] = useState(35);

  useEffect(() => {
    const s = loadSession();
    if (!s) { window.location.href = "/new-game"; return; }
    setSession(s);
    fetch(`/api/saves/${s.saveId}/squad/${s.leagueSlug}/${s.clubSlug}`)
      .then((r) => r.json())
      .then((data: Squad) => setSquad(data))
      .catch(() => {});
  }, []);

  const data = useMemo(
    () => (session ? buildFinanceData(session, squad) : null),
    [session, squad],
  );

  if (!session || !data) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-muted-foreground text-sm">Loading...</p>
      </div>
    );
  }

  const totalRevenue = Object.values(data.revenue).reduce((a, b) => a + b, 0);
  const totalExpenses = Object.values(data.expenses).reduce((a, b) => a + b, 0);
  const salaryRatio = totalRevenue > 0 ? (data.expenses.playerSalaries / totalRevenue) * 100 : 0;

  const warnings = generateWarnings({
    balance: data.balance,
    weeklyProfitLoss: data.weeklyPL,
    salaryToRevenueRatio: salaryRatio,
  });

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <TopNavigation />

      <main className="flex-1 p-4 lg:p-6 overflow-auto">
        <div className="max-w-7xl mx-auto space-y-6">
          <h1 className="text-2xl font-black font-display uppercase tracking-wider m-0">
            Club <span className="text-primary">Finances</span>
          </h1>

          {/* Overview Cards */}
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
              icon={data.weeklyPL >= 0 ? TrendingUp : TrendingDown}
              iconBg={data.weeklyPL >= 0 ? "bg-emerald-500/20" : "bg-red-500/20"}
              iconColor={data.weeklyPL >= 0 ? "text-emerald-400" : "text-red-400"}
              label="Weekly P/L"
              value={`${data.weeklyPL >= 0 ? "+" : ""}${formatCurrency(data.weeklyPL)}`}
              valueColor={data.weeklyPL >= 0 ? "text-emerald-400" : "text-red-400"}
            />
            <div className="card-arcade rounded-xl p-4">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-8 h-8 rounded-lg bg-blue-500/20 flex items-center justify-center">
                  <UsersIcon className="w-4 h-4 text-blue-400" />
                </div>
                <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Followers</span>
              </div>
              <div className="flex items-baseline gap-2">
                <p className="text-2xl font-black font-display text-foreground m-0">
                  {formatNumber(data.followers)}
                </p>
                <span className={`text-xs font-semibold ${data.followersChange >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                  {data.followersChange >= 0 ? "+" : ""}{data.followersChange}%
                </span>
              </div>
            </div>
            <div className="card-arcade rounded-xl p-4">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-8 h-8 rounded-lg bg-yellow-500/20 flex items-center justify-center">
                  <Star className="w-4 h-4 text-yellow-400" />
                </div>
                <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Popularity</span>
              </div>
              <div className="flex items-center gap-2">
                <p className="text-2xl font-black font-display text-foreground m-0">
                  {data.popularity}%
                </p>
                <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-yellow-500 to-yellow-300 rounded-full transition-all"
                    style={{ width: `${data.popularity}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Revenue / Expenses / Ticket */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <RevenueBreakdown revenue={data.revenue} />
            <ExpensesBreakdown expenses={data.expenses} />
            <TicketPricing
              price={ticketPrice}
              onPriceChange={setTicketPrice}
              attendanceRate={data.attendanceRate}
            />
          </div>

          {/* Profit Chart / Warnings */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">
              <ProfitChart data={data.profitHistory} />
            </div>
            <FinanceWarnings warnings={warnings} />
          </div>
        </div>
      </main>

      <StatusBar />
    </div>
  );
}

function OverviewCard({
  icon: Icon,
  iconBg,
  iconColor,
  label,
  value,
  valueColor,
}: {
  icon: typeof Wallet;
  iconBg: string;
  iconColor: string;
  label: string;
  value: string;
  valueColor: string;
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

interface RevenueItem { source: string; amount: number; icon: typeof Tv; color: string }

function RevenueBreakdown({ revenue }: { revenue: FinanceData["revenue"] }) {
  const items: RevenueItem[] = [
    { source: "TV Rights", amount: revenue.tvRights, icon: Tv, color: "bg-blue-500" },
    { source: "Tickets", amount: revenue.tickets, icon: Ticket, color: "bg-emerald-500" },
    { source: "Sponsors", amount: revenue.sponsors, icon: Handshake, color: "bg-purple-500" },
    { source: "Merchandise", amount: revenue.merchandise, icon: ShoppingBag, color: "bg-orange-500" },
    { source: "Prizes", amount: revenue.prizes, icon: Trophy, color: "bg-yellow-500" },
  ];
  const total = items.reduce((s, i) => s + i.amount, 0);

  return (
    <div className="card-arcade rounded-xl p-4">
      <h3 className="text-sm font-bold font-display uppercase tracking-wider text-primary mb-4">Revenue</h3>
      <div className="space-y-3">
        {items.map((item) => {
          const Icon = item.icon;
          const pct = total > 0 ? (item.amount / total) * 100 : 0;
          return (
            <div key={item.source}>
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2">
                  <div className={`w-6 h-6 rounded ${item.color}/20 flex items-center justify-center`}>
                    <Icon className={`w-3 h-3 ${item.color.replace("bg-", "text-")}`} />
                  </div>
                  <span className="text-xs text-muted-foreground">{item.source}</span>
                </div>
                <span className="text-sm font-semibold text-foreground">{formatCurrency(item.amount)}</span>
              </div>
              <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                <div className={`h-full ${item.color} rounded-full transition-all`} style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-4 pt-3 border-t border-border">
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground uppercase tracking-wider">Total Revenue</span>
          <span className="text-lg font-black font-display text-emerald-400">{formatCurrency(total)}</span>
        </div>
      </div>
    </div>
  );
}

interface ExpenseItem { category: string; amount: number; icon: typeof Users; color: string }

function ExpensesBreakdown({ expenses }: { expenses: FinanceData["expenses"] }) {
  const items: ExpenseItem[] = [
    { category: "Player Salaries", amount: expenses.playerSalaries, icon: Users, color: "bg-red-500" },
    { category: "Staff Wages", amount: expenses.staffWages, icon: UserCog, color: "bg-orange-500" },
    { category: "Stadium Ops", amount: expenses.stadiumOps, icon: Building2, color: "bg-blue-500" },
    { category: "Youth Academy", amount: expenses.youthAcademy, icon: GraduationCap, color: "bg-purple-500" },
    { category: "Transfer Fees", amount: expenses.transferFees, icon: ArrowLeftRight, color: "bg-yellow-500" },
  ];
  const total = items.reduce((s, i) => s + i.amount, 0);

  return (
    <div className="card-arcade rounded-xl p-4">
      <h3 className="text-sm font-bold font-display uppercase tracking-wider text-red-400 mb-4">Expenses</h3>
      <div className="space-y-3">
        {items.map((item) => {
          const Icon = item.icon;
          const pct = total > 0 ? (item.amount / total) * 100 : 0;
          return (
            <div key={item.category}>
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2">
                  <div className={`w-6 h-6 rounded ${item.color}/20 flex items-center justify-center`}>
                    <Icon className={`w-3 h-3 ${item.color.replace("bg-", "text-")}`} />
                  </div>
                  <span className="text-xs text-muted-foreground">{item.category}</span>
                </div>
                <span className="text-sm font-semibold text-foreground">{formatCurrency(item.amount)}</span>
              </div>
              <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                <div className={`h-full ${item.color} rounded-full transition-all`} style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-4 pt-3 border-t border-border">
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground uppercase tracking-wider">Total Expenses</span>
          <span className="text-lg font-black font-display text-red-400">{formatCurrency(total)}</span>
        </div>
      </div>
    </div>
  );
}

function TicketPricing({
  price,
  onPriceChange,
  attendanceRate,
}: {
  price: number;
  onPriceChange: (p: number) => void;
  attendanceRate: number;
}) {
  const minPrice = 10;
  const maxPrice = 80;
  const pct = ((price - minPrice) / (maxPrice - minPrice)) * 100;

  const status = attendanceRate >= 90
    ? { label: "Sold Out Risk", color: "text-emerald-400", bg: "bg-emerald-500" }
    : attendanceRate >= 70
      ? { label: "Good", color: "text-primary", bg: "bg-primary" }
      : attendanceRate >= 50
        ? { label: "Moderate", color: "text-yellow-400", bg: "bg-yellow-500" }
        : { label: "Low", color: "text-red-400", bg: "bg-red-500" };

  return (
    <div className="card-arcade rounded-xl p-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-bold font-display uppercase tracking-wider text-primary flex items-center gap-2">
          <Ticket className="w-4 h-4" />
          Ticket Pricing
        </h3>
        <div className="group relative">
          <Info className="w-4 h-4 text-muted-foreground cursor-help" />
          <div className="absolute right-0 top-6 w-48 p-2 bg-card border border-border rounded-lg text-xs text-muted-foreground opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-10">
            Higher prices = more revenue but lower attendance. Find the balance!
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between mb-4">
        <span className="text-xs text-muted-foreground">Current Price</span>
        <span className="text-2xl font-black font-display text-foreground">€{price}</span>
      </div>

      <div className="mb-4">
        <div className="relative h-2 bg-muted rounded-full">
          <div
            className="absolute h-full bg-gradient-to-r from-emerald-500 via-primary to-red-500 rounded-full"
            style={{ width: `${pct}%` }}
          />
          <input
            type="range"
            min={minPrice}
            max={maxPrice}
            value={price}
            onChange={(e) => onPriceChange(Number(e.target.value))}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
          <div
            className="absolute top-1/2 -translate-y-1/2 w-5 h-5 bg-foreground rounded-full border-2 border-primary shadow-lg pointer-events-none"
            style={{ left: `calc(${pct}% - 10px)` }}
          />
        </div>
        <div className="flex justify-between mt-1">
          <span className="text-[10px] text-muted-foreground">€{minPrice}</span>
          <span className="text-[10px] text-muted-foreground">€{maxPrice}</span>
        </div>
      </div>

      <div className="p-3 bg-muted/50 rounded-lg">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-muted-foreground">Expected Attendance</span>
          <span className={`text-xs font-semibold ${status.color}`}>{status.label}</span>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
            <div className={`h-full ${status.bg} rounded-full transition-all`} style={{ width: `${attendanceRate}%` }} />
          </div>
          <span className="text-sm font-bold text-foreground">{attendanceRate}%</span>
        </div>
      </div>
    </div>
  );
}

function ProfitChart({ data }: { data: FinanceData["profitHistory"] }) {
  const maxRevenue = Math.max(...data.map((d) => d.revenue), 1);
  const latestProfit = data[data.length - 1]?.profit ?? 0;
  const prevProfit = data[data.length - 2]?.profit ?? 0;
  const trend = prevProfit !== 0 ? ((latestProfit - prevProfit) / Math.abs(prevProfit)) * 100 : 0;

  return (
    <div className="card-arcade rounded-xl p-4 h-full">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-bold font-display uppercase tracking-wider text-primary">
          Weekly Profit Trend
        </h3>
        <div className="flex items-center gap-2">
          {trend >= 0 ? (
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          ) : (
            <TrendingDown className="w-4 h-4 text-red-400" />
          )}
          <span className={`text-sm font-bold ${trend >= 0 ? "text-emerald-400" : "text-red-400"}`}>
            {trend >= 0 ? "+" : ""}{trend.toFixed(1)}%
          </span>
        </div>
      </div>

      <div className="flex items-end gap-2 h-48">
        {data.map((d) => {
          const revH = (d.revenue / maxRevenue) * 100;
          const profH = (d.profit / maxRevenue) * 100;
          return (
            <div key={d.week} className="flex-1 flex flex-col items-center gap-1">
              <div className="w-full flex items-end gap-0.5 flex-1">
                <div className="relative flex-1 flex items-end justify-center group">
                  <div
                    className="w-full bg-emerald-500/30 rounded-t transition-all"
                    style={{ height: `${revH}%` }}
                  />
                  <div className="absolute bottom-full mb-1 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                    <div className="bg-card border border-border rounded-lg px-2 py-1 text-[10px] whitespace-nowrap shadow-lg">
                      <span className="text-emerald-400">Rev: {formatShort(d.revenue)}</span>
                    </div>
                  </div>
                </div>
                <div className="relative flex-1 flex items-end justify-center group">
                  <div
                    className={`w-full rounded-t transition-all ${d.profit >= 0 ? "bg-blue-500/40" : "bg-red-500/40"}`}
                    style={{ height: `${Math.abs(profH)}%` }}
                  />
                  <div className="absolute bottom-full mb-1 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                    <div className="bg-card border border-border rounded-lg px-2 py-1 text-[10px] whitespace-nowrap shadow-lg">
                      <span className={d.profit >= 0 ? "text-blue-400" : "text-red-400"}>
                        P/L: {d.profit >= 0 ? "+" : ""}{formatShort(d.profit)}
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

interface Warning {
  id: string;
  type: "danger" | "warning" | "info";
  title: string;
  message: string;
  icon: typeof AlertTriangle;
}

function FinanceWarnings({ warnings }: { warnings: Warning[] }) {
  if (warnings.length === 0) {
    return (
      <div className="card-arcade rounded-xl p-4">
        <h3 className="text-sm font-bold font-display uppercase tracking-wider text-emerald-400 flex items-center gap-2 mb-4">
          <AlertTriangle className="w-4 h-4" />
          Financial Alerts
        </h3>
        <div className="flex items-center gap-3 p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10">
          <AlertTriangle className="w-5 h-5 text-emerald-400 shrink-0" />
          <div>
            <p className="text-sm font-semibold text-foreground m-0">All Clear</p>
            <p className="text-xs text-muted-foreground mt-0.5 m-0">No financial concerns at the moment.</p>
          </div>
        </div>
      </div>
    );
  }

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

function generateWarnings(d: {
  balance: number;
  weeklyProfitLoss: number;
  salaryToRevenueRatio: number;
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

  if (d.weeklyProfitLoss < -500000) {
    out.push({
      id: "heavy-losses",
      type: "danger",
      title: "Heavy Weekly Losses",
      message: "You're losing significant money each week. Review your budget immediately.",
      icon: TrendingDown,
    });
  } else if (d.weeklyProfitLoss < 0) {
    out.push({
      id: "weekly-loss",
      type: "warning",
      title: "Weekly Loss",
      message: "Expenses exceed revenue. Monitor closely to avoid debt.",
      icon: TrendingDown,
    });
  }

  if (d.salaryToRevenueRatio > 70) {
    out.push({
      id: "high-wages",
      type: "warning",
      title: "High Wage Bill",
      message: `Salaries are ${d.salaryToRevenueRatio.toFixed(0)}% of revenue. Consider reducing the wage bill.`,
      icon: Users,
    });
  }

  return out;
}
