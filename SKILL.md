---
name: peg-wc
description: >-
  Build accessible forms and UI with peg-wc, a zero-dependency Web Components library
  (<peg-button>, <peg-toggle-button>, <peg-input>, <peg-textarea>, <peg-select>, <peg-checkbox>,
  <peg-radio>, <peg-toggle>, <peg-slider>). Use when adding, configuring, validating, or theming
  <peg-*> elements, importing peg-wc entrypoints or Radix Colors theme presets, or
  customizing --peg-* CSS tokens.
---

# peg-wc (v0.1.0)

`peg-wc` is a lightweight, strictly zero-dependency ESM Web Components library targeting March 2023+ evergreen browsers (Safari 16.4+, Chrome/Edge 111+, Firefox 113+).

## Critical Rules

Follow these invariants whenever writing `peg-wc` code:

1. **Always load `peg-wc/theme.css`.** Component stylesheets reference `--peg-*` tokens directly with no hardcoded `var()` fallbacks. Load any optional Radix preset (`peg-wc/themes/<name>.css`) *after* `peg-wc/theme.css`.
2. **Import `<peg-toggle-button>` from `peg-wc/button` and `<peg-textarea>` from `peg-wc/input`.** `import 'peg-wc/button'` registers both `<peg-button>` and `<peg-toggle-button>`; `import 'peg-wc/input'` registers both `<peg-input>` and `<peg-textarea>`.
3. **Never pass unsupported attributes — invalid combinations throw `Error`.** Validation runs synchronously in `connectedCallback()` and inside a `queueMicrotask()` in `attributeChangedCallback()`.
4. **Label every control properly.**
   - `<peg-input>`, `<peg-textarea>`, `<peg-select>`, `<peg-slider>`: use an external `<label for="id">` or `aria-label`.
   - `<peg-checkbox>`, `<peg-radio>`, `<peg-toggle>`: use inline default-slot text (`<peg-checkbox>Accept</peg-checkbox>`), an external `<label for="id">`, or `aria-label`.
   - Icon-only `<peg-button>`, icon-only `<peg-toggle-button>`, and clickable buttons in `<peg-input>` slots: always provide `aria-label` (keep toggle-button labels stable rather than swapping text on press).
5. **Override global `--peg-*` tokens, not invented per-component variables.** Hover/active tints derive automatically via `color-mix()`. The only component-specific token is `--peg-textarea-resize`.

---

## Installation & Imports

### Package Exports

| Import Path | Registers / Exports |
| :--- | :--- |
| `peg-wc` | Registers all 9 elements; exports all classes, base classes, `PEG_WC_VERSION`, and TS types (`ButtonType`, `ButtonVariant`, `ToggleButtonVariant`, `InputType`, `TextareaWrap`) |
| `peg-wc/peg-wc.js` | Single-file standalone ESM bundle (ideal for `<script type="module">` / CDN) |
| `peg-wc/button` | `<peg-button>` (`PegButton`) **and** `<peg-toggle-button>` (`PegToggleButton`) |
| `peg-wc/input` | `<peg-input>` (`PegInput`) **and** `<peg-textarea>` (`PegTextarea`) |
| `peg-wc/select` | `<peg-select>` · `PegSelect` |
| `peg-wc/checkbox` | `<peg-checkbox>` · `PegCheckbox` |
| `peg-wc/radio` | `<peg-radio>` · `PegRadio` |
| `peg-wc/toggle` | `<peg-toggle>` · `PegToggle` |
| `peg-wc/slider` | `<peg-slider>` · `PegSlider` |
| `peg-wc/theme.css` | **Required** base structural tokens, default `green` palette, FOUC rules, and slotted input icon sizing |
| `peg-wc/themes/<name>.css` | Optional color-only override from the 31 Radix Colors presets |
| `peg-wc/SKILL.md` | This skill file |

### Bundler / TypeScript / SCSS

```bash
npm install peg-wc
```

```scss
// styles.scss (or CSS @import)
@use 'peg-wc/theme.css';
@use 'peg-wc/themes/indigo.css'; // optional preset override

$brand-accent: #7c3aed;
:root {
  --peg-color-accent: #{$brand-accent};
}
```

```ts
// Import only the components you need (auto-registers custom elements and augments HTMLElementTagNameMap)
import 'peg-wc/button';
import 'peg-wc/input'; // registers <peg-input> and <peg-textarea>
import type { PegButton } from 'peg-wc/button';

const saveBtn = document.querySelector<PegButton>('#save');
if (saveBtn) {
  saveBtn.loading = true;
  saveBtn.disabled = true;
}
```

### Plain HTML / CDN

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/peg-wc/dist/theme.css" />
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/peg-wc/dist/themes/indigo.css" />
<script type="module" src="https://cdn.jsdelivr.net/npm/peg-wc/dist/peg-wc.js"></script>
<!-- Or single component: .../dist/button.js -->
```

---

## Component Reference

### `<peg-button>` (`PegButton`)

- **Import:** `peg-wc/button`
- **Parts:** `control`
- **Slots:** default (label), `icon` (leading HTML/SVG icon; auto-circular when `icon` is populated and default slot is empty)
- **Custom States (`:state()`):** `icon-only`, `loading`
- **Attributes / Properties:**
  - `variant`: `'primary' | 'secondary' | 'outline' | 'ghost'` (default `'primary'`)
  - `type`: `'submit' | 'button' | 'reset'` (default `'submit'`; harmless no-op outside a `<form>`)
  - `disabled`: `boolean` (also respects `<fieldset disabled>`)
  - `loading`: `boolean` (shows animated dots, hides content with `opacity: 0` to preserve exact size and accessible name, sets `aria-busy="true"`; does **not** auto-disable)
  - `href`: `string | null` (switches inner element from `<button>` to `<a>`)
  - `target`, `rel`: `string | null` (auto-applies `rel="noopener noreferrer"` when `target="_blank"` and `rel` is omitted)
  - `name`, `value`: `string | null` / `string` (temporarily submitted in `FormData` on submit when `name` is set)
  - `form` (readonly): associated `HTMLFormElement | null`
- **Throws on:** invalid `type`, invalid `variant`, `href` combined with `type="submit"` or `type="reset"`, or `href` combined with `disabled`.
- **Accessibility & Usage:**
  - Pair `loading` with `disabled` when preventing duplicate clicks/submissions. Because `peg-wc` avoids hardcoded English strings, pair with an external `aria-live="polite"` status region (or localized `aria-label`) if screen-reader progress announcements are needed.
  - Icon-only buttons (`<peg-button aria-label="Settings"><svg slot="icon" aria-hidden="true">...</svg></peg-button>`) must have `aria-label`.

### `<peg-toggle-button>` (`PegToggleButton`)

- **Import:** `peg-wc/button` (registered alongside `<peg-button>`)
- **Parts:** `control`
- **Slots:** default (label), `icon` (unpressed / shared HTML/SVG icon), `icon-pressed` (optional pressed-state icon with vertical elevator swap; auto-circular when default slot is empty)
- **Custom States (`:state()`):** `pressed`, `icon-only`
- **Events:** `input` (bubbles, composed), `change` (bubbles)
- **Attributes / Properties:**
  - `variant`: `'outline' | 'ghost'` (default `'outline'`; neutral OFF → accent ON with Seated Peg Latch inner shadow)
  - `pressed`: `boolean` (live pressed state reflected to `aria-pressed="true" | "false"`)
  - `defaultPressed`: `boolean` (reflects the `pressed` attribute; restored on `<form>` reset)
  - `disabled`: `boolean` (also respects `<fieldset disabled>`)
  - `name`, `value`: `string | null` / `string` (default `'on'`; submits `value` in `FormData` when pressed and `name` is set)
  - `form` (readonly): associated `HTMLFormElement | null`
- **Throws on:** invalid `variant`.
- **Accessibility & Usage:**
  - Renders `<button type="button">` with `aria-pressed`, so clicking or pressing `Enter`/`Space` never submits an enclosing form.
  - Keep a stable accessible label (e.g. `aria-label="Dark mode"`) instead of rewriting label text on press so screen readers announce the state change cleanly.

### `<peg-input>` (`PegInput`)

- **Import:** `peg-wc/input` (also registers `<peg-textarea>`)
- **Parts:** `field`, `control`, `start`, `end`
- **Slots:** `start` (inline-start adornment), `end` (inline-end adornment) — RTL-friendly
- **Events:** `input`, `change` (bubbles, composed)
- **Attributes / Properties:**
  - `type`: `'text' | 'email' | 'password' | 'search' | 'tel' | 'url' | 'number' | 'date' | 'time' | 'datetime-local' | 'month' | 'week'` (default `'text'`)
  - `name`, `value`, `defaultValue`, `placeholder`, `autocomplete`, `inputmode` (`inputMode`), `enterkeyhint` (`enterKeyHint`), `pattern`
  - `disabled`, `readonly` (`readOnly`), `required` (`boolean`)
  - `minlength` (`minLength`), `maxlength` (`maxLength`), `min`, `max`, `step`
- **Methods:** `focus()`, `select()`, `setSelectionRange(start, end, direction?)`, `checkValidity()`, `reportValidity()`, `setCustomValidity(msg)`
- **Behavior:** IME-safe `Enter` submits the owning `<form>`.
- **Throws on:** unsupported `type` (including `checkbox`, `radio`, `range`, `button`, `submit`, `reset` — use the dedicated `<peg-*>` component instead), negative/non-integer `minlength`/`maxlength`, `minlength > maxlength`, numeric `min > max`, or non-positive `step` (unless `'any'`).
- **Icons & Adornments:**
  - Decorative icon: `<svg slot="start" aria-hidden="true">...</svg>` (clicking it focuses the input).
  - Interactive action: `<button slot="end" type="button" aria-label="Clear">...</button>` (styled as a bare icon at rest; becomes `inert` when `<peg-input disabled>` is set, remains interactive on `readonly`).

```html
<label for="q">Search</label>
<peg-input id="q" name="q" type="search" placeholder="Search docs...">
  <svg slot="start" viewBox="0 0 24 24" aria-hidden="true"><!-- ... --></svg>
  <button slot="end" type="button" aria-label="Clear search">
    <svg viewBox="0 0 24 24" aria-hidden="true"><!-- ... --></svg>
  </button>
</peg-input>
```

### `<peg-textarea>` (`PegTextarea`)

- **Import:** `peg-wc/input`
- **Parts:** `field`, `control`
- **Token:** `--peg-textarea-resize` (default `vertical`)
- **Events:** `input`, `change`
- **Attributes / Properties:**
  - `name`, `value`, `defaultValue` (uses `value` attribute if present, otherwise initial light-DOM text content)
  - `placeholder`, `autocomplete`, `enterkeyhint` (`enterKeyHint`)
  - `rows` (default `2`), `cols` (default `20`), `minlength` (`minLength`), `maxlength` (`maxLength`)
  - `wrap`: `'soft' | 'hard'` (default `'soft'`)
  - `disabled`, `readonly` (`readOnly`), `required` (`boolean`)
- **Methods:** `focus()`, `select()`, `setSelectionRange()`, `checkValidity()`, `reportValidity()`, `setCustomValidity()`
- **Throws on:** invalid `wrap`, non-positive/non-integer `rows` or `cols`, negative/non-integer `minlength`/`maxlength`, or `minlength > maxlength`.

### `<peg-select>` (`PegSelect`)

- **Import:** `peg-wc/select`
- **Parts:** `field`, `control`, `listbox`
- **Children:** native `<option>` and `<optgroup>` elements (observed dynamically via `MutationObserver`)
- **Events:** `input`, `change`
- **Attributes / Properties:**
  - `name`, `value`, `autocomplete`
  - `selectedIndex` (`number`), `options` (readonly `HTMLOptionsCollection | null`)
  - `disabled`, `required` (`boolean`)
- **Methods:** `checkValidity()`, `reportValidity()`, `setCustomValidity()`
- **Throws on:** `multiple` attribute (not supported in v1).
- **Icons inside `<option>`:** Place a direct child with `slot="icon"` inside `<option>`; it is cloned into both the listbox row and the selected trigger (IDs stripped, `aria-hidden="true"` added).
- **Keyboard:** `ArrowDown`/`ArrowUp`, `Home`/`End`, `Enter`/`Space`, `Escape`, and type-ahead search. Uses top-layer `popover="manual"` with fixed-position fallback and viewport-aware top/bottom placement.

```html
<label for="theme">Accent</label>
<peg-select id="theme" name="theme" value="green" required>
  <option value="">Choose one</option>
  <optgroup label="Colors">
    <option value="green">
      <span slot="icon" style="background:#30a46c;border-radius:0.25rem" aria-hidden="true"></span>
      Green
    </option>
    <option value="indigo">Indigo</option>
  </optgroup>
</peg-select>
```

### `<peg-checkbox>` (`PegCheckbox`)

- **Import:** `peg-wc/checkbox`
- **Parts:** `box`, `control`, `label`
- **Slots:** default (optional inline label text)
- **Events:** `input`, `change`
- **Attributes / Properties:**
  - `name`, `value` (default `'on'`, submitted only when `checked`)
  - `checked` / `defaultChecked` (`boolean`)
  - `indeterminate` (`boolean`, JS property only; takes visual precedence over `checked`, persists across programmatic property changes, and clears automatically on user toggle or form reset)
  - `sparks` (`boolean`, opt-in peg-dot confetti burst on dynamic check/indeterminate transitions; skipped under reduced motion and initial load)
  - `disabled`, `required` (`boolean`)

### `<peg-radio>` (`PegRadio`)

- **Import:** `peg-wc/radio`
- **Parts:** `circle`, `control`, `label`
- **Slots:** default (optional inline label text)
- **Events:** `input`, `change`
- **Attributes / Properties:** `name`, `value` (default `'on'`), `checked` / `defaultChecked`, `disabled`, `required`
- **Group Behavior:** Radios sharing the same `name` inside the same `<form>` (or root tree when outside a form) automatically coordinate mutual exclusion, roving `tabindex`, wrapping arrow-key navigation (RTL-aware, skipping disabled options), directional peg animation, and group `required` validation. Wrap groups in `<fieldset><legend>...</legend>...</fieldset>`.

### `<peg-toggle>` (`PegToggle`)

- **Import:** `peg-wc/toggle`
- **Parts:** `track`, `thumb`, `control`, `label`
- **Slots:** default (optional inline label text)
- **ARIA:** inner `<input type="checkbox" role="switch">`
- **Events:** `input`, `change`
- **Attributes / Properties:** `name`, `value` (default `'on'`), `checked` / `defaultChecked`, `disabled`, `required`

### `<peg-slider>` (`PegSlider`)

- **Import:** `peg-wc/slider`
- **Parts:** `control`
- **Events:** `input`, `change`
- **Attributes / Properties:**
  - `name`
  - `min` (default `'0'`), `max` (default `'100'`), `step` (default `'1'`, or `'any'`)
  - `value` (`string`), `valueAsNumber` (`number`), `defaultValue` (`string`, defaults to snapped midpoint)
  - `disabled` (`boolean`)
- **Throws on:** non-finite `min` or `max`, `min >= max`, or non-positive `step` (unless `'any'`). Values set via `.value` / `.valueAsNumber` clamp to `[min, max]` and snap to `step`.

---

## Form Integration & Validation Lifecycle

All controls participate natively in `<form>`, `new FormData(form)`, `<fieldset disabled>`, `form.reset()`, session/autofill restoration (`formStateRestoreCallback`), and the Constraint Validation API (`form`, `validity`, `validationMessage`, `willValidate`, `checkValidity()`, `reportValidity()`, `setCustomValidity()`).

```html
<form id="profile">
  <label for="email">Email</label>
  <peg-input id="email" name="email" type="email" required></peg-input>

  <label for="bio">Bio</label>
  <peg-textarea id="bio" name="bio" rows="3">Initial text</peg-textarea>

  <fieldset>
    <legend>Plan</legend>
    <peg-radio name="plan" value="free" checked>Free</peg-radio>
    <peg-radio name="plan" value="pro">Pro</peg-radio>
  </fieldset>

  <peg-toggle name="digest" value="weekly" checked>Weekly digest</peg-toggle>
  <peg-checkbox name="terms" required>I accept the terms</peg-checkbox>

  <peg-button type="submit">Save</peg-button>
  <peg-button type="reset" variant="secondary">Reset</peg-button>
</form>
```

**Deferred attribute validation:** Because `attributeChangedCallback()` validates in a `queueMicrotask()`, sequential JS updates settle cleanly before throwing:

```js
// Valid — microtask validates after both attributes update
slider.setAttribute('min', '200');
slider.setAttribute('max', '300');
```

---

## Theming, Color Modes & Motion

### Global CSS Custom Properties (`peg-wc/theme.css`)

Default palette is Radix Colors `green` (`sage` neutral + `green` accent + `red` danger):

| Token | Default | Purpose |
| :--- | :--- | :--- |
| `--peg-font-family` | `inherit` | Font family for controls |
| `--peg-font-size` | `0.875rem` | Base control font size |
| `--peg-font-weight` | `inherit` | Base control font weight |
| `--peg-line-height` | `1.4` | Base control line height |
| `--peg-radius` | `0.375rem` | Shared corner radius (checkbox, focus outlines) |
| `--peg-transition-duration` | `120ms` | Master animation/transition clock (`0s` disables motion) |
| `--peg-color-bg` | `light-dark(#fbfdfc, #101211)` | Page & focused input background |
| `--peg-color-surface` | `light-dark(#f7f9f8, #171918)` | Recessed control background |
| `--peg-color-text` | `light-dark(#1a211e, #eceeed)` | Primary text |
| `--peg-color-text-muted` | `light-dark(#5f6563, #adb5b2)` | Placeholders, icons, muted labels |
| `--peg-color-border` | `light-dark(#cbcfcd, #444947)` | Control borders & slider track |
| `--peg-color-accent` | `light-dark(#218358, #218358)` | Solid primary fill & active controls |
| `--peg-color-accent-contrast` | `light-dark(#ffffff, #ffffff)` | Text/icons on `--peg-color-accent` |
| `--peg-color-accent-text` | `light-dark(#1f714d, #3dd68c)` | Accessible accent text for `secondary`/`outline`/`ghost` buttons |
| `--peg-color-focus` | `light-dark(#5bb98b, #2f7c57)` | Focus rings & sweeps |
| `--peg-color-danger` | `light-dark(#ce2c31, #ec5d5e)` | Invalid borders, washes, and error accents |
| `--peg-textarea-resize` | `vertical` | Component-specific `<peg-textarea>` CSS `resize` |

**Scoped overrides** work directly on host selectors — derived hover/active colors adapt automatically:

```css
peg-button.destructive {
  --peg-color-accent: var(--peg-color-danger);
  --peg-color-accent-text: var(--peg-color-danger);
}
```

### Radix Colors Presets (`peg-wc/themes/<name>.css`)

All 31 WCAG AA-verified presets (load after `peg-wc/theme.css`):

- **Colors (25):** `tomato`, `red`, `ruby`, `crimson`, `pink`, `plum`, `purple`, `violet`, `iris`, `indigo`, `blue`, `cyan`, `teal`, `jade`, `green`, `grass`, `bronze`, `gold`, `brown`, `orange`, `amber`, `yellow`, `lime`, `mint`, `sky`
- **Neutrals (6):** `gray`, `mauve`, `slate`, `sage`, `olive`, `sand`

*(The 5 bright presets — `amber`, `yellow`, `lime`, `mint`, `sky` — automatically pair `--peg-color-accent` with dark `--peg-color-accent-contrast` for WCAG AA contrast.)*

### Light/Dark Mode & Reduced Motion

- **Automatic dark mode:** Works out of the box via `:root { color-scheme: light dark; }` and `light-dark()` (with `@supports not (color: light-dark(white, black))` fallbacks for March 2023 browsers).
- **Explicit theme override:** Set `data-peg-theme="light"` or `data-peg-theme="dark"` on `<html>` (updates `color-scheme` and March 2023 fallbacks).
- **Reduced motion:** Automatically respected via `@media (prefers-reduced-motion: reduce)`. To force reduced motion programmatically, set `data-peg-reduced-motion` on `<html>` or `--peg-transition-duration: 0s` on `:root` or any subtree.

---

## SSR / Declarative Shadow DOM, FOUC & RTL

- **FOUC mitigation:** `peg-wc/theme.css` includes `:not(:defined)` layout defaults for all 8 elements.
- **Declarative Shadow DOM (DSD):** Components reuse existing shadow roots and `[part="control"]` elements, upgrade missing visual layers cleanly, and suppress upgrade transition flashes:

```html
<peg-button>
  <template shadowrootmode="open">
    <button class="control" part="control" type="button"><slot></slot></button>
  </template>
  Save
</peg-button>
```

- **RTL:** Set `dir="rtl"` on `<html>` or any container. All 8 components adapt automatically (logical `slot="start"`/`slot="end"` on `<peg-input>`, RTL arrow keys on `<peg-radio>`, inline-start popover alignment on `<peg-select>`, logical track/thumb direction on `<peg-toggle>` and `<peg-slider>`).

---

## Common Mistakes to Avoid

- **Forgetting `peg-wc/theme.css`** → controls render unstyled/transparent because component CSS intentionally omits `var()` fallbacks.
- **Importing `peg-wc/textarea`** → does not exist; import `peg-wc/input`.
- **Using `<peg-input type="checkbox" | "radio" | "range" | "submit">`** → throws; use `<peg-checkbox>`, `<peg-radio>`, `<peg-slider>`, or `<peg-button>`.
- **Setting `multiple` on `<peg-select>`** → throws (not supported in v1).
- **Combining `href` with `disabled` or `type="submit"|"reset"` on `<peg-button>`** → throws.
- **Expecting `<peg-button loading>` to block clicks** → `loading` only updates visuals and `aria-busy="true"`; add `disabled` too if clicks should be blocked.
- **Calling `form.requestSubmit(pegButton)`** → throws in browsers because custom elements are not valid native submitters; call `form.requestSubmit()` or let `<peg-button type="submit">` handle clicks.
