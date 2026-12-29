# <img src="docs/logo.svg" alt="" width="28" height="28" align="absmiddle" /> peg-wc

A lightweight, zero-dependency Web Components library providing native-feeling
form elements and basic UI primitives (`<peg-button>`, `<peg-input>`,
`<peg-textarea>`, `<peg-select>`, `<peg-checkbox>`, `<peg-radio>`,
`<peg-toggle>`, `<peg-slider>`).

> Agent instructions: [AGENTS.md](./AGENTS.md)

## Prerequisites

- Node.js `v24+` (uses Node's native TypeScript support for build scripts and
  unit tests) and `npm`
- Evergreen browser baseline: Safari 16.4+, Chrome/Edge 111+, Firefox 113+

## Quick Start

```bash
# 1. Install dev dependencies
npm install

# 2. Build bundles, type declarations, and theme CSS
npm run build

# 3. Preview docs & component playground locally
npm run dev

# 4. Run checks
npm run typecheck
npm run test:unit
npm run test:e2e
```

## Common Commands

| Task                 | Command                                                                 |
| :------------------- | :---------------------------------------------------------------------- |
| **Dev / Playground** | `npm run dev` (serves `docs/` at `http://127.0.0.1:4173/docs/`)         |
| **Build**            | `npm run build` (`esbuild` bundles + `.d.ts` + theme CSS + size report) |
| **Typecheck**        | `npm run typecheck` (`tsc --noEmit`)                                    |
| **Unit Tests**       | `npm run test:unit` (`node --test` on `tests/unit/`)                    |
| **E2E & A11y Tests** | `npm run test:e2e` (`playwright test` w/ `@axe-core/playwright`)        |
| **All Tests**        | `npm test`                                                              |

## Project Layout

- `AGENTS.md` — Collaboration rules, guardrails, and verification gates for
  coding agents
- `.agents/` — Project skills for coding agents
