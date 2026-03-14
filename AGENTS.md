# AGENTS.md

Guidance for coding agents working in this repository.

## 1) Project Snapshot

- Type: static frontend game (no backend, no bundler).
- Stack: `index.html` + `styles.css` + `main.js` + image assets.
- Runtime dependency: Matter.js loaded from CDN in `index.html`.
- Entry point: `index.html`.
- Main game logic: `main.js`.
- Styles: `styles.css`.
- Assets: `image/*.png` (Chinese filenames are intentional, do not rename).

## 2) Source Of Truth For Game Data

- Fruit/merge order is defined in `FRUIT_ORDER` in `main.js`.
- The final target fruit should stay last in `FRUIT_ORDER` (`"大夕瓜"`).
- Each fruit item defines:
  - `file` (must match actual image basename),
  - `radius`,
  - `score`.
- `fruitByLevel` derives runtime metadata (`name`, `src`, `level`).

## 3) Build, Lint, Test, Run Commands

This repo currently has no `package.json`, no formal build step, and no test runner.

### Run locally

- Open directly: double-click `index.html` in a desktop browser.
- Or serve statically from repo root (if tool exists):
  - `npx serve .`
  - then open reported URL.

### Build

- Build command: not applicable (static project, no bundling).

### Lint / static checks

- JS syntax check:
  - `node --check main.js`
- CSS/HTML linting:
  - not configured in this repository.

### Tests

- Automated test suite: not configured.
- Single-test command: not available (no test framework present).
- Manual smoke test checklist:
  1. Load page without console errors.
  2. Move mouse over canvas and verify guide fruit tracks X.
  3. Click to drop exactly one fruit per release window.
  4. Verify same-level collisions merge to next level.
  5. Verify score increments on merge.
  6. Verify best score persists after reload (`localStorage`).
  7. Verify game-over overlay appears after sustained red-line overflow.
  8. Verify restart and play-again reset game state cleanly.

## 4) Repository Rules Discovery

Searched for agent rule files:

- `.cursor/rules/*`: not found.
- `.cursorrules`: not found.
- `.github/copilot-instructions.md`: not found.

If any of these files are added later, treat them as higher-priority guidance and update this document.

## 5) Editing Principles For This Repo

- Prefer incremental edits; do not rewrite the whole project.
- Keep file count low unless a split clearly improves maintainability.
- Preserve current architecture unless user requests structural changes.
- Do not rename image files in `image/`.
- Keep gameplay behavior aligned with classic merge-watermelon flow.

## 6) JavaScript Style Guidelines

### Language / module style

- Use plain browser JavaScript (no TypeScript, no module bundling assumptions).
- Keep script compatible with direct browser execution from `index.html`.
- Do not introduce Node-only APIs into runtime game code.

### Naming

- Constants: `UPPER_SNAKE_CASE` for top-level configuration keys where appropriate.
- Runtime mutable variables: `camelCase` (`bestScore`, `pointerX`, etc.).
- Functions: verb-led `camelCase` (`spawnDroppedFruit`, `updateScoreUI`).
- Boolean state: prefix with `is/has/can` when practical (`canDrop`, `gameOver`).

### Function design

- Keep functions focused on one responsibility.
- Prefer pure helpers for math/data transforms (`clamp`, level lookup).
- Keep render/update/event code separated logically.
- Centralize tunable gameplay values in config objects near top of file.

### Imports / dependencies

- Matter.js is globally available as `Matter` from CDN script tag.
- Destructure only the symbols actually used from `Matter`.
- Remove unused destructured symbols during cleanup.

### Error handling

- Handle async asset-loading failures with clear user-visible fallback text.
- Log unexpected runtime errors via `console.error` during bootstrap/init.
- Guard actions by state (`gameOver`, cooldown, null checks) before mutating world.

### State and side effects

- Keep authoritative game state in top-level variables in `main.js`.
- Ensure reset flows clear timers/effects/locks and restore defaults.
- Avoid duplicate event bindings on restart.
- Avoid hidden implicit state transitions; keep transitions explicit.

### Timing and physics

- Use config constants for gravity, spawn timing, danger timing, restitution.
- Keep balancing tweaks small and centralized.
- When adjusting difficulty, prefer parameter tuning over logic rewrites.

## 7) Canvas Rendering Guidelines

- Keep canvas internal size and logical coordinates consistent.
- If introducing DPI scaling, ensure coordinate math and input mapping remain correct.
- Preserve image aspect ratio when drawing sprites.
- Avoid excessive upscaling of low-resolution textures.
- Keep visual effects subtle and performant.

## 8) CSS Style Guidelines

- Keep design modern/minimal and consistent with existing visual language.
- Reuse CSS custom properties in `:root` for colors/radii/shadows.
- Prefer class-based styling; avoid heavy inline styles.
- Maintain clear panel hierarchy and whitespace.
- Keep animations lightweight and short.

## 9) HTML Guidelines

- Keep semantic structure: header, panel, game area, overlays.
- Preserve IDs used by `main.js` unless updating JS in the same change.
- Keep page title fixed to game name unless user asks otherwise.

## 10) Asset Handling Rules

- Reference assets via `./image/<basename>.png`.
- Use file basename as display/config identity.
- Keep merge order editable via `FRUIT_ORDER` array order.
- Do not duplicate assets unless explicitly required.

## 11) Change Validation Before Handoff

- Run `node --check main.js` after JS edits.
- Manually open the page and test key game loop interactions.
- Confirm no broken image paths.
- Confirm no obvious console errors.
- Summarize what changed and where (`index.html`, `styles.css`, `main.js`).

## 12) When Adding Tooling Later

If a future PR adds `package.json` and tooling, update this file with:

- canonical install command,
- canonical build/lint/test commands,
- exact single-test command pattern (for example `npm test -- <pattern>`),
- formatting/lint config references.

Until then, keep guidance aligned with the current no-build static workflow.
