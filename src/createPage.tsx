import { createRoot } from "react-dom/client";
import "@/index.css";

export function createPage(Component: React.ComponentType) {
  function start() {
    createRoot(document.getElementById("root")!).render(<Component />);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
}
