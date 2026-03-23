import type { ReactNode } from "react";
import { TopNavigation } from "@/GameInterface/Components/TopNavigation";
import { StatusBar } from "@/GameInterface/Components/StatusBar";

export function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <TopNavigation />
      <main className="flex-1 flex flex-col overflow-auto">
        {children}
      </main>
      <StatusBar />
    </div>
  );
}
