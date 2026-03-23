import { Construction, ArrowLeft } from "lucide-react";
import { TopNavigation } from "@/GameInterface/Components/TopNavigation";
import { StatusBar } from "@/GameInterface/Components/StatusBar";

const PAGE_META: Record<string, { title: string; description: string }> = {
  tactics:   { title: "Tactics",   description: "Set up your game plan, pressing triggers, and in-possession instructions." },
  formation: { title: "Formation", description: "Drag players into position and create custom formations." },
  finances:  { title: "Finances",  description: "Manage your club budget, sponsorships, and revenue streams." },
  staff:     { title: "Staff",     description: "Hire coaches, physios, and scouts to improve your club." },
  stats:     { title: "Stats",     description: "Deep-dive into player and team performance analytics." },
};

export function ComingSoonScreen() {
  const slug = window.location.pathname.replace("/", "") || "unknown";
  const meta = PAGE_META[slug] ?? { title: slug.charAt(0).toUpperCase() + slug.slice(1), description: "This feature is under development." };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <TopNavigation />

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-lg w-full text-center space-y-8">
          <div className="relative inline-flex items-center justify-center">
            <div className="absolute w-32 h-32 rounded-full bg-primary/10 animate-pulse" />
            <div className="relative w-24 h-24 rounded-2xl card-arcade border-glow flex items-center justify-center">
              <Construction className="w-10 h-10 text-primary" />
            </div>
          </div>

          <div className="space-y-3">
            <h1 className="text-3xl font-black font-display text-foreground uppercase tracking-wider m-0">
              {meta.title}
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed m-0">
              {meta.description}
            </p>
          </div>

          <div className="card-arcade rounded-xl p-6 border-glow space-y-4">
            <p className="text-lg font-bold text-primary glow-text uppercase tracking-wider m-0 font-display">
              Coming Soon
            </p>
            <p className="text-xs text-muted-foreground m-0">
              This feature is still being built. Check back later!
            </p>
            <div className="flex justify-center gap-2">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="w-2.5 h-2.5 rounded-full bg-primary/60"
                  style={{
                    animation: `pulse 1.5s ease-in-out ${i * 0.3}s infinite`,
                  }}
                />
              ))}
            </div>
          </div>

          <a
            href="/dashboard"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-secondary/50 border border-border hover:border-primary/50 text-foreground font-semibold text-sm uppercase tracking-wider transition-all hover:scale-[1.02] no-underline"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Dashboard
          </a>
        </div>
      </main>

      <StatusBar />
    </div>
  );
}
