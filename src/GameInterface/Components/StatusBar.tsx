import { DollarSign, Newspaper, Users, Palette } from "lucide-react";
import type { ComponentType, SVGProps } from "react";

export function StatusBar() {
  return (
    <footer className="h-14 border-t border-border bg-card/90 backdrop-blur-md px-4 shrink-0">
      <div className="h-full flex items-center justify-between">
        <div className="flex items-center gap-6">
          <StatusItem icon={DollarSign} label="12M" sublabel="Budget" color="text-primary" />
          <StatusItem icon={Newspaper} label="1" sublabel="Unread" color="text-chart-4" highlight />
          <StatusItem icon={Users} label="25" sublabel="Players" color="text-accent" />
        </div>

        <div className="flex items-center gap-4">
          <span className="text-xs text-muted-foreground flex items-center gap-2 font-semibold uppercase tracking-wider">
            <Palette className="w-4 h-4" />
            Theme
          </span>
          <div className="flex items-center gap-2 bg-muted/30 rounded-xl px-3 py-2 border border-border">
            <TeamColorButton color="green" hue="160" active />
            <TeamColorButton color="blue" hue="240" />
            <TeamColorButton color="red" hue="20" />
            <TeamColorButton color="yellow" hue="85" />
            <TeamColorButton color="purple" hue="290" />
            <TeamColorButton color="orange" hue="45" />
            <TeamColorButton color="cyan" hue="195" />
          </div>
        </div>
      </div>
    </footer>
  );
}

function StatusItem({
  icon: Icon,
  label,
  sublabel,
  color,
  highlight = false,
}: {
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  label: string;
  sublabel: string;
  color: string;
  highlight?: boolean;
}) {
  return (
    <div className={`flex items-center gap-3 ${highlight ? "animate-pulse" : ""}`}>
      <div className={`w-9 h-9 rounded-lg ${color.replace("text-", "bg-")}/20 flex items-center justify-center`}>
        <Icon className={`w-5 h-5 ${color}`} />
      </div>
      <div className="flex flex-col">
        <span className="text-sm font-black text-foreground font-display">{label}</span>
        <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">{sublabel}</span>
      </div>
    </div>
  );
}

function TeamColorButton({
  color,
  hue,
  active = false,
}: {
  color: string;
  hue: string;
  active?: boolean;
}) {
  const handleClick = () => {
    document.documentElement.setAttribute("data-team", color);
  };

  return (
    <button
      onClick={handleClick}
      className={`w-6 h-6 rounded-full border-2 transition-all hover:scale-110 cursor-pointer ${
        active
          ? "border-foreground scale-110 ring-2 ring-foreground/20"
          : "border-transparent hover:border-foreground/30"
      }`}
      style={{
        backgroundColor: `oklch(0.65 0.18 ${hue})`,
        boxShadow: active ? `0 0 12px oklch(0.65 0.18 ${hue} / 0.5)` : "none",
      }}
      title={`${color.charAt(0).toUpperCase() + color.slice(1)} theme`}
    />
  );
}
