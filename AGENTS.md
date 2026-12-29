# AGENTS.md — peg-wc

**peg-wc** is a lightweight, zero-dependency Web Components library providing native-feeling form elements and basic UI primitives (`<peg-*>`).

---

## 1. Collaboration & Communication Style

- **Audience & Involvement:** Treat the user as an experienced **Software Engineer + Product Manager** who wants to stay **actively involved in technical decisions and understand what is going on**.
- **Collaborative Design-First:** Before implementing a milestone, new component, or non-trivial architectural change, briefly propose the component API, DOM/Shadow DOM structure, CSS/theming approach, and key trade-offs for user sign-off.
- **Transparency While Building:** Explain non-obvious technical choices as you go rather than silently making sweeping decisions. Keep updates and questions concise, structured, and recommendation-first.
- **Routine Autonomy:** Once a design is agreed upon, handle routine implementation details, boilerplate, and tests cleanly without asking for permission on every trivial line—while still surfacing any unexpected edge cases or trade-offs that arise.
- **Pragmatic Judgement:** Treat existing conventions and ADRs as strong defaults, not dogma—if a cleaner approach, smaller output, or our local environment suggests a better alternative, propose it to the user with the trade-offs.
- **Git Hygiene:** Primary branch is `main`. Commit **automatically and frequently in small, focused commits** whenever a clean, verified checkpoint or logical slice is ready (local-first; commits can always be undone or squashed later). Use concise, descriptive commit messages (e.g., `feat:`, `fix:`, `chore:`, `docs:`). Never commit secrets, `.env` files, local databases, or generated build artifacts (`dist/`).
- **Parallel Worktrees:** For concurrent tasks, use Git worktrees (Antigravity New Worktree mode or `git worktree add .worktrees/<name> -b <branch>`); `.worktrees/` is gitignored. Bootstrap fresh worktrees lacking `node_modules/` or `dist/` with `npm run setup`. Ports are isolated automatically: `npm run dev` auto-increments from `4173` if busy (or honors `--port`/`PORT`), and `npm run test:e2e` uses a deterministic per-worktree port (`4200–4899`) with `reuseExistingServer: false`. On parallel topic-branch worktrees (branch != `main`), do not edit `.agents/memory/STATE.md` or `.agents/memory/DECISIONS.md` — summarize updates in the final handoff and apply them on `main` after merging. Always remove any temporary branches and worktrees created for a session after merging to `main` (`git worktree remove <path>` and `git branch -d <branch>`). Coordinate/sequence edits to shared conflict-prone files (`src/themes/base.css`, `docs/index.html`, `package.json`).

---

## 2. Session Continuity & Agent Memory

Persistent state lives locally in `.agents/memory/` (gitignored — do not stage or commit these files; if they are not already present on your machine, create them):

- **[.agents/memory/STATE.md](./.agents/memory/STATE.md)** — Current phase, milestone checklist, environment notes, open questions, and next actions. **Read this at the start of every session or phase.**
- **[.agents/memory/DECISIONS.md](./.agents/memory/DECISIONS.md)** — Lightweight Architecture & Product Decision Log (ADRs). Record every significant decision and user answer here so future sessions do not re-litigate settled choices.
- **[.agents/memory/SCRATCH.md](./.agents/memory/SCRATCH.md)** — Working scratchpad for browser quirks, Shadow DOM / `ElementInternals` findings, and debugging notes. Never store secrets or sensitive/personal data here.

Update `STATE.md` (and `DECISIONS.md` if applicable) at the end of every milestone or before pausing for user input. See `.agents/skills/session-handoff/SKILL.md`.

---

## 3. Tech Stack & Architectural Guardrails

Do not deviate from these stack choices without explicit user approval:

- **Runtime Dependencies:** None (strictly zero 3rd-party runtime dependencies).
- **Language & Build:** TypeScript (strict mode) + `esbuild` (`scripts/build.ts`) + `.d.ts` declaration generation, published as a single ESM (`"type": "module"`) npm package with subpath `exports`. Run build scripts and unit tests directly with Node's native TypeScript support (no `tsx`/`ts-node`).
- **Browser Baseline:** March 2023+ evergreen browsers (Safari 16.4+, Chrome/Edge 111+, Firefox 113+).
- **Web Platform APIs:** Prefer standard APIs (`Shadow DOM`, `ElementInternals`, `color-scheme`, `color-mix()`, `prefers-color-scheme`, `prefers-reduced-motion`, Declarative Shadow DOM). Progressively enhance with ARIA Element Reflection (`aria*Elements`) and `ShadowRoot.referenceTarget` with 2023 fallbacks. Avoid clever abstractions.
- **Testing:** Node built-in test runner (`node --test`) for pure TS unit tests (`tests/unit/`) + Playwright (`@playwright/test`) and `@axe-core/playwright` across Chromium, Firefox, and WebKit (`tests/e2e/`).
- **Theming Presets:** Build-time generated from `@radix-ui/colors` (strictly in `devDependencies`) into `dist/themes/*.css` with MIT attribution in headers and `THIRD_PARTY_NOTICES.md`.
- **Package Manager & Linter/Formatter:** `npm` (publishes to npmjs.com, automatically available on `yarn`, `pnpm`, and `bun`). Typechecking via strict `tsc --noEmit` only (no external linter/formatter for now).

---

## 4. Non-Negotiable Domain Invariants

1. **Secrets & Personal Data Safety:** Secrets live strictly in `.env` (gitignored). Never commit `.env`, `data/`, local databases, publish tokens, or personal/sensitive files.
2. **Zero Runtime Dependencies:** `package.json` must never declare `dependencies` (only `devDependencies` for build/test/lint tooling).
3. **Naming Conventions:** Custom element tags use the `<peg-*>` prefix (e.g., `<peg-button>`, `<peg-input>`, `<peg-toggle>`) and exported classes use matching PascalCase (`PegButton`, `PegInput`, `PegToggle`).
4. **Single-Package Subpath Distribution:** Keep everything in one npm package with granular subpath `exports` (`./button`, `./input`, `./theme.css`, `./themes/*`, etc.) rather than splitting into a multi-package monorepo.
5. **Graceful Degradation & Validation Lifecycle:** Guard `attachInternals()` so missing `ElementInternals` never throws. Validate attributes synchronously in `connectedCallback()` and via `queueMicrotask()` in `attributeChangedCallback()`, keeping pure validation rules in `src/base/validators.ts`.
6. **Theming & Accessibility:** All theming uses global `--peg-*` CSS custom properties provided by `theme.css` (without hardcoded `var()` fallbacks), `color-scheme: light dark`, `prefers-color-scheme`, `color-mix()`, and `prefers-reduced-motion`. Prefer native elements inside Shadow DOM, support `:not(:defined)` FOUC mitigation and Declarative Shadow DOM, and ship MIT attribution for `@radix-ui/colors` in `THIRD_PARTY_NOTICES.md`.
7. **Docs & Consumer Skill Sync (Critical):** Any time a component, attribute, property, event, method, validation rule, CSS part, slot, package export, or `--peg-*` token changes, update **both** the docs site (`docs/`) **and** root `SKILL.md` in lockstep before committing.

---

## 4b. Code Style, Bundle Size & Comments

- **Small Output Size:** Prioritize minimal shipped byte size (minified JS/CSS, lean shadow templates, minimal runtime abstractions) without making source code messy or overly clever.
- **Minimal Initial Styling:** Keep initial v1 component styles very basic and clean—avoid visual bloat early and iterate on design polish after all components are complete.
- **Quotes & Formatting:** Use single quotes (`'`) instead of double quotes (`"`) everywhere in JS/TS (except where double quotes are required, e.g., JSON or HTML attributes inside templates).
- **Clean, Modular Source:** Use descriptive variable names and extract helper functions/files when logic grows complex rather than piling up inline complexity.
- **JSDoc (`/** */`):** Document all public functions, classes, interfaces, variables, enums, etc. with `/** */` comments. Skip JSDoc on trivial, self-explanatory items where the name already states the full meaning.
- **Inline Comments:** Use inline comments sparingly—only when code is genuinely non-obvious, especially to explain *why* something is done a certain way or when code intentionally looks like it might be wrong at first glance. If code is hard to follow, prefer extracting a clear helper first.

---

## 5. Verification Gates

Before considering any code change complete (and before committing a checkpoint):

- **Typecheck:** `npm run typecheck` (`tsc --noEmit`)
- **Unit Tests:** `npm run test:unit` (`node --test`)
- **Build:** `npm run build` (`node scripts/build.ts` — `esbuild` bundles, `.d.ts` declarations, and theme CSS)
- **E2E & A11y Tests:** `npm run test:e2e` (`playwright test` across Chromium, Firefox, WebKit + `@axe-core/playwright`)
- **Docs & `SKILL.md` Sync:** Confirm any changes to component APIs, attributes, events, methods, validation rules, CSS parts, slots, exports, or `--peg-*` tokens are updated in both `docs/` and root `SKILL.md`.

See `.agents/skills/verify-and-build/SKILL.md` for the full verification pipeline.

---

## 6. Project Skills (`.agents/skills/`)

Specialized multi-step runbooks live in `.agents/skills/` and are loaded on demand:

- `brainstorm` — Divergent text ideation followed by a temporary interactive `docs/` comparison page for evaluating visual/motion options live before committing to a production implementation.
- `session-handoff` — Updating `.agents/memory/` docs cleanly and checkpointing git at milestone boundaries.
- `verify-and-build` — Typecheck, `node --test` unit tests, Playwright + axe E2E/a11y tests, and `esbuild` build verification pipeline.
