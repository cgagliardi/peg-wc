# peg-wc

A lightweight, zero-dependency Web Components library providing native-feeling form elements and basic UI primitives (`<peg-button>`, `<peg-input>`, `<peg-textarea>`, `<peg-select>`, `<peg-checkbox>`, `<peg-radio>`, `<peg-toggle>`, `<peg-slider>`). Built for longevity, small bundle sizes, clean standard APIs, and effortless theming with built-in browser features.

> Deeper spec: [project-spec.md](./project-spec.md) · Agent instructions: [AGENTS.md](./AGENTS.md)

## Prerequisites

- Node.js (v24+ detected locally; exact minimum version & package manager TBD in Phase 1)
- Evergreen browser baseline: Safari 16.4+, Chrome/Edge 111+, Firefox 113+

## Quick Start

> Tooling setup (`package.json`, `esbuild` pipeline, test runner, and linter) will be finalized in Phase 1.

```bash
# 1. Copy environment template if local env vars are ever needed
cp .env.example .env

# 2. Install dependencies (TBD once package manager is chosen)
# npm install

# 3. Build / run dev checks (TBD in Phase 1)
```

## Common Commands

| Task | Command |
| :--- | :--- |
| **Build** | `npm run build` (`scripts/build.ts`: `esbuild` + `.d.ts` + themes) *(scaffolded in Phase 1)* |
| **Typecheck** | `npx tsc --noEmit` *(scaffolded in Phase 1)* |
| **Unit Tests** | `node --test` (`tests/unit/`) |
| **E2E & A11y Tests** | `npx playwright test` (`tests/e2e/` w/ `@axe-core/playwright`) |
| **Lint / Format** | `TBD` *(decided in Phase 1)* |

## Project Layout

- `project-spec.md` — Product & technical specification
- `AGENTS.md` — Collaboration rules, guardrails, and verification gates for coding agents
- `.agents/` — Persistent agent memory (`STATE.md`, `DECISIONS.md`, `SCRATCH.md`) and project skills
