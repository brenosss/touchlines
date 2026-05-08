import { createRoot } from "react-dom/client";
import "@/index.css";
import { GameSaveProvider } from "@/GameInterface/GameSaveProvider";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import { AuthGate } from "@/GameInterface/AuthGate";

export interface CreatePageOptions {
  /** Skip the auth gate + GameSaveProvider. Used for landing & login. */
  public?: boolean;
}

export function createPage(Component: React.ComponentType, options: CreatePageOptions = {}) {
  function start() {
    const inner = options.public ? (
      <Component />
    ) : (
      <AuthGate>
        <GameSaveProvider>
          <Component />
        </GameSaveProvider>
      </AuthGate>
    );

    createRoot(document.getElementById("root")!).render(
      <LanguageProvider>{inner}</LanguageProvider>,
    );
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
}
