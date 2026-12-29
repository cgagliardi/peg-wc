---
name: verify-and-build
description: >-
  Use this skill after code changes to run the project's full typecheck, unit test,
  Playwright/axe E2E, and esbuild verification pipeline before committing a checkpoint.
---

# Verify and Build

Run every applicable check below and fix any errors before considering changes complete.

## Checks

1. **Typecheck:** `npm run typecheck` (`tsc --noEmit`)
2. **Unit Tests (pure TS):** `npm run test:unit` (`node --test`)
3. **Build (`esbuild` + `.d.ts` + themes):** `npm run build`
4. **E2E & Accessibility Tests (Chromium, Firefox, WebKit):** `npm run test:e2e` (`playwright test`, includes `@axe-core/playwright` checks)
5. **Docs & `SKILL.md` Sync:** Confirm any changes to component APIs, CSS parts, slots, validation rules, exports, or `--peg-*` tokens are updated in both `docs/` and root `SKILL.md`.
