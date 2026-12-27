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
```

### Supported Consumption Modes
1. **ESM / TypeScript Subpath Imports (Primary):**
   ```ts
   import 'peg-wc/button';
   import 'peg-wc/toggle';
   // Or register all v1 elements at once:
   import 'peg-wc';
   ```
2. **Single `<script type="module">` Header Bundle:**
   ```html
   <link rel="stylesheet" href="theme.css" />
   <script type="module" src="peg-wc.js"></script>
   ```
3. **Automatic Free CDN Mirroring (Post-Publish):**
   No separate CDN registration is required. Publishing to `npmjs.com` (with 2FA enabled) automatically makes the package available via:
   * **jsDelivr:** `https://cdn.jsdelivr.net/npm/peg-wc@0.1.0/dist/index.js`
   * **unpkg:** `https://unpkg.com/peg-wc@0.1.0/dist/index.js`
   * **esm.sh:** `https://esm.sh/peg-wc@0.1.0/button`
   *(Optional future enhancement: expose raw classes under `./<component>/class` only if it does not complicate the default auto-registering import API.)*

---

## 3. Repository Structure

```text
peg-wc/
├── src/
│   ├── base/
│   │   ├── peg-element.ts        # Shared base class, validation helpers, ElementInternals guard
│   │   └── validators.ts         # Pure TypeScript attribute validation helpers (unit-testable)
│   ├── components/
│   │   ├── button/
│   │   │   ├── peg-button.ts
│   │   │   └── peg-button.css
│   │   ├── input/
│   │   ├── textarea/
│   │   ├── select/
│   │   ├── checkbox/
│   │   ├── radio/
│   │   ├── toggle/
│   │   └── slider/
│   ├── themes/
│   │   ├── base.css              # Core tokens, color-scheme, :not(:defined) FOUC mitigation
│   │   └── presets/              # Build-time generated Radix Colors presets (e.g. blue.css, slate.css)
│   └── index.ts                  # Re-exports and registers all v1 components
├── tests/
│   ├── unit/                     # Node built-in test runner (`node --test`) for pure TS logic
│   └── e2e/                      # Playwright + @axe-core/playwright browser tests
├── scripts/
│   ├── build.ts                  # esbuild bundling + theme generation
│   └── generate-themes.ts        # Optional dev script baking @radix-ui/colors into dist/themes/*.css
├── dist/                         # Build output (gitignored, published to npm)
├── SKILL.md                      # Co-located agent skill documenting APIs, tokens, & rules
├── THIRD_PARTY_NOTICES.md        # MIT attribution notice for @radix-ui/colors
├── LICENSE                       # MIT License for peg-wc
├── package.json
└── tsconfig.json
```

---

## 4. V1 Component Scope

Every component uses **Shadow DOM**, standard HTML attributes (kebab-case) mirrored to JS properties (camelCase), and standard DOM events (e.g., `input`, `change`, `focus`, `blur`). Custom events, when strictly necessary, use the `peg-` prefix.

| Tag | Class | Notes |
|---|---|---|
| `<peg-button>` | `PegButton` | Renders `<a href="..." target="...">` when `href` is set; otherwise renders native `<button>`. Throws on invalid combos (e.g., `href` + `type="submit"`, `href` + `disabled` if unsupported semantically). |
| `<peg-input>` | `PegInput` | Form-associated standard text/number/email/etc. input. |
| `<peg-textarea>` | `PegTextarea` | Form-associated multi-line text input. |
| `<peg-select>` | `PegSelect` | Form-associated select control. |
| `<peg-checkbox>` | `PegCheckbox` | Form-associated checkbox control. |
| `<peg-radio>` | `PegRadio` | Form-associated radio control with keyboard arrow navigation. |
| `<peg-toggle>` | `PegToggle` | Form-associated switch (`role="switch"`). |
| `<peg-slider>` | `PegSlider` | Form-associated range slider (`role="slider"`). Throws if `min >= max`. |

*(Future scope, not in v1: `<peg-tabs>` and additional layout/disclosure widgets.)*

---

## 5. Form Participation & Graceful Degradation

* **Form Association:** Form controls declare `static formAssociated = true` and call `this.attachInternals()` when available.
* **Graceful Fallback:** Always guard `attachInternals()` and its methods:
  ```ts
  protected internals: ElementInternals | null =
    typeof this.attachInternals === 'function' ? this.attachInternals() : null;
  ```
  If an environment lacks `ElementInternals`, the component must **not throw**—it continues to render, handle user interaction, and dispatch standard `input`/`change` events.
* **Supported Form Features (when `internals` is present):** `FormData` participation via `setFormValue()`, `formResetCallback()`, `formDisabledCallback()` (`<fieldset disabled>`), and native constraint validation (`setValidity()`, `checkValidity()`, `reportValidity()`).

---

## 6. Attribute Validation Lifecycle

Invalid attribute combinations must fail fast and loudly, without breaking sequential DOM updates in JavaScript.

1. **`connectedCallback()` (Synchronous Throw):** Validate initial attributes immediately upon connection. Invalid markup (e.g., `<peg-button href="/home" type="submit">` or `<peg-slider min="10" max="5">`) throws synchronously.
2. **`attributeChangedCallback()` (Microtask Validation):** When already connected, schedule validation inside `queueMicrotask()` rather than throwing synchronously. This ensures sequential mutations settle first:
   ```js
   btn.setAttribute('type', 'submit');
   btn.removeAttribute('href'); // Settles in the same tick; no false error
   ```
   If the resulting state is still invalid when the microtask runs, throw an `Error` with a clear message naming the element and conflicting attributes.
3. **Pure Validators:** Keep validation rules in `src/base/validators.ts` as pure functions so they can be thoroughly unit-tested in Node.

---

## 7. Theming, Colors & Motion

* **CSS Custom Properties Only:** All theming is performed via global `--peg-*` CSS custom properties defined in `theme.css` (`--peg-color-bg`, `--peg-color-surface`, `--peg-color-text`, `--peg-color-text-muted`, `--peg-color-border`, `--peg-color-accent`, `--peg-color-accent-contrast`, `--peg-color-focus`, `--peg-color-danger`, `--peg-radius`, `--peg-font-family`, `--peg-font-size`, `--peg-font-weight`, `--peg-line-height`).
  * Components reference global `--peg-*` tokens directly with **no hardcoded `var()` fallbacks**, so consumers must load `theme.css` (or define the full token set themselves).
  * To override a single element type or instance, set global `--peg-*` tokens directly on the host selector (e.g., `peg-button.primary { --peg-color-surface: var(--peg-color-accent); }`) rather than relying on per-component wrapper tokens.
  * Rare component-specific non-color properties with no global equivalent (such as `--peg-textarea-resize`) may define a component token with its default value.
* **Light/Dark Theme Support:** Define color tokens with CSS `light-dark()` so May 2024+ browsers respond directly to `color-scheme: light | dark | light dark` on any element, paired with a March 2023 fallback inside `@supports not (color: light-dark(white, black))` using `:where(...)` selectors and `data-peg-theme="light" | "dark" | "system"`. Place site-wide overrides on `<html>` so viewport scrollbars and canvas match; setting `data-peg-theme` on elements below `<html>` is only fully supported on May 2024+ browsers and may have quirks on older browsers.
* **Derived States with `color-mix()`:** To keep the token surface minimal, derive hover, active, subtle border, and disabled states directly with `color-mix(in srgb, ...)` without duplicate solid fallback declarations, since all March 2023+ baseline browsers support `color-mix()`.
* **Reduced Motion:** Any transitions or animations must respect `@media (prefers-reduced-motion: reduce)` by disabling motion (`transition: none; animation: none;`).
* **Preset Color Themes (Radix Colors):**
  * Provide optional CSS preset files (e.g., `dist/themes/slate.css`, `dist/themes/blue.css`) generated from `@radix-ui/colors` scales.
  * Keep `@radix-ui/colors` strictly in `devDependencies` (never `dependencies`) so the published package has zero runtime dependencies.
  * **Radix MIT Attribution Notice:** Copy the MIT license text into `THIRD_PARTY_NOTICES.md` and include a concise attribution header at the top of generated theme CSS files:
    ```css
    /*
     * Color scales derived from Radix Colors (https://www.radix-ui.com/colors)
     * Copyright (c) 2022-present WorkOS. Licensed under the MIT License.
     */
    ```
    In `THIRD_PARTY_NOTICES.md`, include the full MIT license notice for `@radix-ui/colors` and list it in `package.json`'s `"files"` array so the attribution ships with every npm install.

---

## 8. Accessibility (Shadow DOM)

Building on the March 2023 baseline with progressive enhancement for newer cross-Shadow DOM APIs:

* **Outward References (shadow root → light DOM):** Use **ARIA Element Reflection** (`aria*Elements` properties) where supported.
* **Inward References (light DOM `<label for="...">` / `aria-labelledby` → shadow root):** Opt into the **Reference Target API** (`ShadowRoot.referenceTarget`) as a progressive enhancement.
* **2023 Fallback:** When `referenceTarget` is unavailable, forward `aria-label` / slotted label text directly onto the internal native control so accessible names remain intact across older browsers.
* **Native Semantics First:** Prefer real `<button>`, `<a>`, `<input>`, `<select>`, and `<textarea>` inside the shadow root over custom ARIA simulations.
* **Focus & Keyboard:** Ensure visible `:focus-visible` outlines, logical `Tab` order, `Enter`/`Space` activation, and arrow-key support for `<peg-radio>` and `<peg-slider>`.

---

## 9. Pre-JS Rendering & FOUC Mitigation

* **CSS `:not(:defined)` Rules:** Include lightweight baseline sizing/layout rules in `theme.css` targeting `:not(:defined)` (e.g., `peg-button:not(:defined)`) to minimize layout shift before JS upgrades the custom element.
* **Declarative Shadow DOM (DSD):** Components should be compatible with SSR/static-HTML consumers emitting `<template shadowrootmode="open">` so markup renders accurately pre-JS.
* **Future Exploration (Out of Scope for v1):** A two-stage lightweight header definition script + deferred initialization with `jsaction`-style event queuing. Documented as a potential future project, not implemented in v1.

---

## 10. Agent Skill (`SKILL.md`)

Ship `SKILL.md` directly inside the `peg-wc` repository and npm package (via `"files"` and `"exports": { "./SKILL.md": "./SKILL.md" }`). This keeps agent instructions version-locked to the exact component attributes, validation rules, and CSS custom property tokens.

---

## 11. Testing & Validation Strategy

1. **Unit Tests (`node --test`):**
   * Zero extra test framework dependency.
   * Covers pure TypeScript logic: `validators.ts`, attribute/property parsing, value clamping/stepping (`<peg-slider>`), and build utilities.
2. **End-to-End & Accessibility Tests (Playwright + `@axe-core/playwright`):**
   * Run across Chromium, Firefox, and WebKit.
   * **Automated A11y:** Run `axe` checks on every component in light mode, dark mode, disabled, and invalid states.
   * **Accessibility Tree Assertions:** Query controls using `getByRole()` (`button`, `switch`, `slider`, `textbox`, `checkbox`, `radio`) and `getByLabel()`.
   * **Interaction & Media Tests:** Verify keyboard navigation, `ElementInternals` form submission/reset/validation, `prefers-color-scheme`, and `prefers-reduced-motion`.
   * **Error Tests:** Assert synchronous throws in `connectedCallback()` and microtask-deferred throws (and non-throws on valid sequential mutations) in `attributeChangedCallback()`.
3. **Manual Release Check:**
   * Spot-check screen reader announcements (e.g., VoiceOver on macOS) for cross-Shadow DOM label/reference behavior before major releases.

---

## 12. Initial Bootstrap Checklist (for Antigravity)

1. Initialize `package.json` (`MIT`, `type: "module"`, `exports`, `files`, devDependencies: `typescript`, `esbuild`, `@radix-ui/colors`, `@playwright/test`, `@axe-core/playwright`).
2. Add `LICENSE` (MIT) and `THIRD_PARTY_NOTICES.md` (Radix Colors MIT notice).
3. Configure `tsconfig.json` (strict mode, `.d.ts` emission) and `scripts/build.ts` (`esbuild` per-component ESM + single bundle + theme CSS).
4. Implement `src/base/peg-element.ts`, `src/base/validators.ts`, and `src/themes/base.css`.
5. Build v1 components starting with `<peg-button>` as the reference implementation (including validation lifecycle, `href`/`target` rendering, and Playwright + axe tests).
6. Add `SKILL.md` documenting the finalized v1 API and theming tokens.