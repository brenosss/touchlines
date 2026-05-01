---
description: Use Bun instead of Node.js, npm, pnpm, or vite.
globs: "*.ts, *.tsx, *.html, *.css, *.js, *.jsx, package.json"
alwaysApply: false
---

- Never use relative imports use @
- This is a prototype — no backward compatibility with existing save files is required. When the save format changes, old saves are simply invalid. Do not add migration code or legacy fallbacks.
- For any question about engine behaviour from a debug snapshot (`debug/*.json`), call the `futsim-engine` MCP tools first (`summary`, `score_off_ball`, `score_defensive_intent`, `evaluate_all_passes`, `evaluate_carry`, `evaluate_shot`, etc.). Do not write a replay script unless the MCP can't answer the question. See [.claude/rules/game-engine/mcp-debug.md](.claude/rules/game-engine/mcp-debug.md) for caveats.
- **Tactics → team intents migration (long-term):** the eventual goal is for `TacticalStyle` to be a *collection of TeamIntents* — each user-facing tactic is just a bundle of conditional intents that fire based on situation, not a static config snapshot. We are migrating incrementally: each iteration adds one more behaviour into the intent system. Do NOT do a full migration in one go — extend the intent registry one intent/effect at a time, and only for the tactic currently being balanced. See [.claude/rules/game-engine/tactics-as-intents.md](.claude/rules/game-engine/tactics-as-intents.md) for the design.