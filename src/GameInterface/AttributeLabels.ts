/**
 * Central definitions for player attribute labels and descriptions.
 * Use these in the UI for tooltips, stat panels, player cards, etc.
 */

export type AttributeId =
  | "passing"
  | "vision"
  | "finishing"
  | "shotPower"
  | "pressing"
  | "tackling"
  | "speed"
  | "acceleration"
  | "firstTouch"
  | "dribbling";

export interface AttributeLabel {
  id: AttributeId;
  label: string;
  description: string;
}

export const ATTRIBUTE_LABELS: Record<AttributeId, AttributeLabel> = {
  passing: {
    id: "passing",
    label: "Passing",
    description:
      "How accurately the player delivers short and medium passes.",
  },
  vision: {
    id: "vision",
    label: "Vision",
    description:
      "How well the player sees options, especially forward or difficult passes.",
  },
  finishing: {
    id: "finishing",
    label: "Finishing",
    description: "How accurate the player is when shooting at goal.",
  },
  shotPower: {
    id: "shotPower",
    label: "Shot power",
    description: "How hard the player strikes the ball.",
  },
  pressing: {
    id: "pressing",
    label: "Pressing",
    description:
      "How effectively the player closes down opponents and applies pressure.",
  },
  tackling: {
    id: "tackling",
    label: "Tackling",
    description: "How well the player wins the ball in challenges.",
  },
  speed: {
    id: "speed",
    label: "Speed",
    description: "Top movement speed.",
  },
  acceleration: {
    id: "acceleration",
    label: "Acceleration",
    description:
      "How quickly the player reaches speed and reacts to movement changes.",
  },
  firstTouch: {
    id: "firstTouch",
    label: "First touch",
    description: "How cleanly the player controls the ball on reception.",
  },
  dribbling: {
    id: "dribbling",
    label: "Dribbling",
    description:
      "How well the player carries the ball and beats pressure while moving.",
  },
};

/** All attribute entries in a stable order for listing in the UI. */
export const ATTRIBUTE_LIST: AttributeLabel[] = Object.values(ATTRIBUTE_LABELS);

/** Grouped by category for player profile layout (Technical / Mental / Physical). */
export const ATTRIBUTE_GROUPS: { title: string; ids: AttributeId[] }[] = [
  {
    title: "Technical",
    ids: ["passing", "firstTouch", "dribbling", "finishing", "shotPower"],
  },
  {
    title: "Mental",
    ids: ["vision", "pressing"],
  },
  {
    title: "Physical",
    ids: ["speed", "acceleration", "tackling"],
  },
];

/** Get label text for an attribute id. */
export function getAttributeLabel(id: AttributeId): string {
  return ATTRIBUTE_LABELS[id].label;
}

/** Get description for an attribute id. */
export function getAttributeDescription(id: AttributeId): string {
  return ATTRIBUTE_LABELS[id].description;
}
