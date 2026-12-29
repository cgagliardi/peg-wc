---
name: brainstorm
description: >-
  Use this skill when exploring visual, motion, or interaction design options
  for a component: brainstorm concise ideas first, then spin up a temporary
  standalone docs comparison page to preview and refine options live before
  implementing the winner and cleaning up the scratch page.
---

# Brainstorm

Run a fast, collaborative 3-phase design loop when the right visual treatment,
animation, or transition is best chosen by seeing options side-by-side rather
than guessing up front.

## Phase 1 — Divergent Text Ideation (Before Coding)

1. Inspect the target component files and `.agents/memory/DECISIONS.md` (local-only, gitignored; create it if missing) to
   respect settled guardrails:
   - Strictly zero runtime dependencies
   - March 2023+ evergreen browser baseline
   - Global `--peg-*` tokens and `currentColor` (no hardcoded `var()` fallbacks)
   - Reduced-motion support (`prefers-reduced-motion: reduce` and `data-peg-reduced-motion`)
   - Small shipped byte budget
2. Present **4–6 distinct, numbered or lettered ideas** with:
   - How it looks and feels
   - Rough implementation approach and byte cost
   - Reduced-motion fallback behavior
3. Call out a **top recommendation** and why, then wait for the user to pick
   which subset they want to see live.

## Phase 2 — Temporary Interactive Comparison Page

1. Create a standalone, **untracked** scratch HTML file under `docs/`
   (for example, `docs/<topic>-demo.html`). Never clutter `docs/index.html` or
   commit temporary demo pages.
2. Reuse the existing docs shell and built library:
   - `/dist/theme.css`, `<link id="peg-preset-link" rel="stylesheet" />`,
     `/docs/docs.css`, and `<script type="module" src="/dist/index.js"></script>`
   - Standard topbar with **Theme** (`system`/`light`/`dark`), **Color** preset,
     **Reduced motion** toggle, and a link back to `/docs/index.html`
3. Design each option card so differences are effortless to judge at real size:
   - Render real `<peg-*>` components across all relevant variants (`primary`,
     `secondary`, `outline`, `ghost`, `icon-only`, and wider labels)
   - Include feature-specific controls: manual state toggle, **auto-loop**
     toggle for comparing enter/exit transitions hands-free, `disabled` toggle,
     and clickable interactive test buttons to feel press → state → done flows
   - For small micro-animations, add a 2–3× zoomed swatch alongside real buttons
   - When prototyping overlays inside components, wrap the overlay in a
     dedicated `position: absolute; inset: 0` flex-centered container so
     animation `position`/`transform` rules never displace it
   - Keep `font-family`, single quotes (`'`) in JS, and reduced-motion overrides
     consistent with the repo
4. Build `dist/` if missing or stale (`npm run build`), start `npm run dev` as a
   background daemon (`Cache-Control: no-store`, auto-picks an open port from
   `4173`), and share the exact URL (e.g. `http://127.0.0.1:<port>/docs/<topic>-demo.html`).

## Phase 3 — Narrow, Refine & Cleanup

1. Rapidly edit the scratch page as the user eliminates options or tweaks
   timing, easing, alignment, or color. Since `scripts/test-server.ts` serves
   with `Cache-Control: no-store`, a browser refresh shows edits immediately.
2. Once the user picks a winner:
   - **Delete** the temporary `docs/<topic>-demo.html` file (verify with `git status`)
   - Stop the background `npm run dev` demo server automatically upon merging to
     `main` (or earlier when no longer needed)
   - Implement the winning option cleanly in `src/`, update `docs/` and E2E/axe
     tests, and run the `verify-and-build` pipeline before committing
   - When the user asks to commit or merge the winner to `main`, also update
     `.agents/memory/DECISIONS.md` (append a new `ADR-NNN`; create the file if
     not already present) and `.agents/memory/STATE.md` (phase summary, test
     counts, and build sizes) following `session-handoff`. Because
     `.agents/memory/` is gitignored, leave those updates uncommitted locally.
     Only defer memory edits on intermediate parallel worktree checkpoints
     prior to finalization.
   - After merging to `main`, remove any temporary branch or worktree created
     for the session (`git worktree remove <path>` and `git branch -d <branch>`).
