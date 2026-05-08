import { createRoot } from "react-dom/client";
import "@/index.css";
import { GameSaveProvider } from "@/GameInterface/GameSaveProvider";
import { LanguageProvider } from "@/i18n/LanguageProvider";

export function createPage(Component: React.ComponentType) {
  function start() {
    createRoot(document.getElementById("root")!).render(
      <LanguageProvider>
        <GameSaveProvider>
          <Component />
        </GameSaveProvider>
      </LanguageProvider>,
    );
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
}
