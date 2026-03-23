import { useState } from "react";
import { ATTRIBUTE_LIST } from "@/GameInterface/AttributeLabels";

export function AttributeLabelsPanel() {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="card-arcade rounded-xl overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        className="w-full flex items-center justify-between px-3 py-2 text-left text-sm font-semibold text-foreground hover:bg-secondary/30 transition-colors cursor-pointer bg-transparent border-0"
      >
        <span>Player attributes</span>
        <span className="text-muted-foreground">{expanded ? "▼" : "▶"}</span>
      </button>
      {expanded && (
        <div className="px-3 pb-3 pt-0 border-t border-border">
          <ul className="space-y-2 text-xs mt-3 list-none p-0 m-0">
            {ATTRIBUTE_LIST.map((attr) => (
              <li key={attr.id}>
                <span className="font-semibold text-foreground">{attr.label}</span>
                <span className="text-muted-foreground"> — </span>
                <span className="text-muted-foreground/80">{attr.description}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
