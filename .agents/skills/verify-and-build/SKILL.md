---
name: verify-and-build
description: >-
  Use this skill after code changes to run the project's full typecheck, unit test,
  Playwright/axe E2E, and esbuild verification pipeline before committing a checkpoint.
---

# Verify and Build

Run every applicable check below and fix any errors before considering changes complete.

> Note: Exact `package.json` script names and lint/format command will be finalized in Phase 1 once tooling is scaffolded.

## Checks

1. **Lint / Format:** `TBD` *(update once chosen in Phase 1)*
2. **Typecheck:** `npx tsc --noEmit`
3. **Unit Tests (pure TS):** `node --test tests/unit/**/*.test.ts` *(or `npm run test:unit` once wired)*
4. **Build (`esbuild` + `.d.ts` + themes):** `npm run build`
5. **E2E & Accessibility Tests (Chromium, Firefox, WebKit):** `npx playwright test` *(includes `@axe-core/playwright` checks)*
