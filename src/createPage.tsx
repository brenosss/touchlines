import { createRoot } from "react-dom/client";
import "@/index.css";
import { GameSaveProvider } from "@/GameInterface/GameSaveProvider";

export function createPage(Component: React.ComponentType) {
  function start() {
    createRoot(document.getElementById("root")!).render(
      <GameSaveProvider>
        <Component />
      </GameSaveProvider>,
    );
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
}
