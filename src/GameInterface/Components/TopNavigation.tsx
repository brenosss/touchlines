import {
  Settings,
  LayoutGrid,
  DollarSign,
  Users,
  Trophy,
  Shirt,
  Search,
  Newspaper,
  BarChart3,
  ShoppingBag,
  TrendingUp,
  ChevronRight,
} from "lucide-react";
import type { ComponentType, SVGProps } from "react";
import { useGameSave } from "@/GameInterface/GameSaveProvider";

interface NavItem {
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  label: string;
  href: string;
}

const navItems: NavItem[] = [
  { icon: Shirt, label: "Squad", href: "/dashboard" },
  //{ icon: Settings, label: "Tactics", href: "/tactics" },
  { icon: LayoutGrid,  label: "Formation",   href: "/formation" },
  { icon: TrendingUp,  label: "Development", href: "/development" },
  { icon: DollarSign,  label: "Finances",    href: "/finances" },
  { icon: Users, label: "Staff", href: "/staff" },
  { icon: Trophy, label: "Leagues", href: "/leagues" },
  { icon: ShoppingBag, label: "Transfers", href: "/transfers" },
  { icon: Search, label: "Scout", href: "/scout" },
  { icon: Newspaper, label: "Match", href: "/match" },
  { icon: BarChart3, label: "Stats", href: "/stats" },
];

function formatSimDate(dateStr: string): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr + "T12:00:00");
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" });
}

interface Props {
  onAdvanceDay?: () => void;
  advancing?: boolean;
  currentDate?: string;
}

export function TopNavigation({ onAdvanceDay, advancing, currentDate: dateProp }: Props = {}) {
  const { currentDate: fromSave } = useGameSave();
  const currentDate = dateProp ?? fromSave ?? "";

  return (
    <header className="h-16 border-b border-border bg-card/90 backdrop-blur-md shrink-0">
      <nav className="h-full flex items-center justify-between px-4">
        <a href="/" className="flex items-center gap-2 no-underline">
          <span className="text-2xl font-black font-display tracking-tight">
            <span className="text-foreground">FUT</span>
            <span className="text-primary glow-text">SIM</span>
          </span>
        </a>

        <div className="flex items-center gap-1">
          {navItems.map((item) => (
            <a
              key={item.label}
              href={item.href}
              className="group flex flex-col items-center gap-1 px-4 py-2 rounded-lg transition-all hover:bg-primary/10 no-underline"
              title={item.label}
            >
              <item.icon className="w-5 h-5 text-muted-foreground group-hover:text-primary transition-colors" />
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground group-hover:text-foreground transition-colors">
                {item.label}
              </span>
            </a>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <div className="text-sm font-bold text-primary bg-primary/10 px-4 py-2 rounded-lg border border-primary/20 font-display tracking-wider">
            {formatSimDate(currentDate)}
          </div>

          {onAdvanceDay && (
            <button
              type="button"
              onClick={onAdvanceDay}
              disabled={advancing}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-bold uppercase tracking-wider transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed glow-primary cursor-pointer border-0"
            >
              {advancing ? "Simulating..." : "Continue"}
              {!advancing && <ChevronRight className="w-4 h-4" />}
            </button>
          )}
        </div>
      </nav>
    </header>
  );
}
