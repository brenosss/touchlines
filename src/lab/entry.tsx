import { createRoot } from "react-dom/client";
import "@/index.css";
import { LabApp } from "@/lab/LabApp";

function start() {
  createRoot(document.getElementById("root")!).render(<LabApp />);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", start);
} else {
  start();
}
