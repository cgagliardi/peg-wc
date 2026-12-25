# peg-wc — Project Specification

## 1. Overview & Goals

**peg-wc** is a lightweight, zero-dependency Web Components library providing native-feeling form elements and basic UI primitives. It is built for longevity, small bundle sizes, clean standard APIs, and effortless theming using built-in browser features.

* **Package & Repository Name:** `peg-wc` (MIT License)
* **Custom Element Prefix:** `<peg-*>` (e.g., `<peg-button>`, `<peg-input>`, `<peg-toggle>`)
* **Class Naming:** PascalCase matching the tag (e.g., `PegButton`, `PegInput`, `PegToggle`)
* **Runtime Dependencies:** None (zero 3rd-party runtime dependencies)
* **Build Tooling:** TypeScript + `esbuild` + `.d.ts` declaration generation
* **Browser Baseline:** March 2023+ evergreen browsers (Safari 16.4+, Chrome/Edge 111+, Firefox 113+)
* **Core Philosophy:** Fail gracefully when possible. Use standard Web Platform APIs (`Shadow DOM`, `ElementInternals`, `color-scheme`, `color-mix()`, `prefers-color-scheme`, `prefers-reduced-motion`). Avoid clever abstractions.

---

## 2. Package Architecture & Distribution

`peg-wc` ships as a **single npm package** using subpath `exports` so consumers only load what they need without monorepo or multi-package overhead.

### `package.json` Structure
```json
{
  "name": "peg-wc",
  "version": "0.1.0",
  "license": "MIT",
  "type": "module",
  "files": ["dist", "SKILL.md", "LICENSE", "THIRD_PARTY_NOTICES.md"],
  "exports": {
    ".": "./dist/index.js",
    "./button": "./dist/button.js",
    "./input": "./dist/input.js",
    "./textarea": "./dist/textarea.js",
    "./select": "./dist/select.js",
    "./checkbox": "./dist/checkbox.js",
    "./radio": "./dist/radio.js",
    "./toggle": "./dist/toggle.js",
    "./slider": "./dist/slider.js",
    "./theme.css": "./dist/theme.css",
    "./themes/*": "./dist/themes/*.css",
    "./SKILL.md": "./SKILL.md"
  }
}

