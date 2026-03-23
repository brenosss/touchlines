import {
  Popover as HPopover,
  PopoverButton,
  PopoverPanel,
} from "@headlessui/react";
import type { ReactNode } from "react";

type PopoverSide = "top" | "bottom" | "left" | "right";

interface PopoverProps {
  trigger: ReactNode;
  content: ReactNode;
  side?: PopoverSide;
  gap?: number;
}

const SIDE_CLASSES: Record<PopoverSide, string> = {
  top:    "bottom-full left-1/2 -translate-x-1/2 mb-[--gap]",
  bottom: "top-full left-1/2 -translate-x-1/2 mt-[--gap]",
  left:   "right-full top-1/2 -translate-y-1/2 mr-[--gap]",
  right:  "left-full top-1/2 -translate-y-1/2 ml-[--gap]",
};

/**
 * Project-standard popover built on top of headlessui Popover.
 * Handles click-outside, Escape-to-close, and focus management.
 *
 * Usage:
 *   <Popover trigger={<button>open</button>} content={<p>hello</p>} side="bottom" />
 */
export function Popover({ trigger, content, side = "bottom", gap = 8 }: PopoverProps) {
  return (
    <HPopover
      className="relative inline-flex"
      style={{ "--gap": `${gap}px` } as React.CSSProperties}
    >
      <PopoverButton as="div" className="cursor-pointer outline-none">
        {trigger}
      </PopoverButton>

      <PopoverPanel
        anchor={false}
        className={`absolute z-50 min-w-max ${SIDE_CLASSES[side]}`}
        style={{
          animation: "popover-in 0.15s cubic-bezier(0.16, 1, 0.3, 1) both",
        }}
      >
        <div className="rounded-xl border border-border bg-popover shadow-[0_8px_32px_rgba(0,0,0,0.5)] p-3">
          {content}
        </div>
      </PopoverPanel>
    </HPopover>
  );
}
