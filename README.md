# <img src="https://raw.githubusercontent.com/cgagliardi/peg-wc/main/docs/logo.svg" alt="" width="28" height="28" align="absmiddle" /> peg-wc

A zero-dependency Web Components library with just the right amount of whimsy.

- Zero runtime dependencies
- Accessible, localized, and RTL-ready
- Load only the components you use
- 31 [Radix Colors](https://www.radix-ui.com/colors) presets + dark/light mode
- `SKILL.md` included for AI coding agents
- Supports March 2023+ evergreen browsers (Safari 16.4+, Chrome/Edge 111+, Firefox 113+)

**[Documentation & Demos →](https://peg-wc.coryg.com/)** · [Interactive Demos](https://peg-wc.coryg.com/#demo) · [API Reference](https://peg-wc.coryg.com/#api) · [GitHub](https://github.com/cgagliardi/peg-wc)

## Installation

### Plain HTML (CDN)

Load `theme.css` and the blocking classic script in `<head>` for zero flash of
unstyled content:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/peg-wc/dist/theme.css" />
<!-- Optional color preset (green is already the default in theme.css): -->
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/peg-wc/dist/themes/green.css" />
<script src="https://cdn.jsdelivr.net/npm/peg-wc/dist/peg-wc.js"></script>

<peg-button>Save changes</peg-button>
```

`green` is the default preset, with 31 [Radix Colors](https://www.radix-ui.com/colors) presets available under
`dist/themes/<name>.css`. You can also use the non-blocking ES module
(`dist/peg-wc.mjs`).

### TypeScript / npm

```bash
npm install peg-wc
```

Import the required theme CSS and only the components you need (or
`import 'peg-wc';` to register all 10 components at once):

```ts
import 'peg-wc/theme.css'; // or @use 'peg-wc/theme.css'; in CSS/SCSS
import 'peg-wc/button'; // also registers <peg-toggle-button>
import 'peg-wc/input'; // also registers <peg-textarea>
import type { PegButton } from 'peg-wc/button';

const saveBtn = document.querySelector<PegButton>('#save');
if (saveBtn) saveBtn.loading = true;
```

See the [full documentation](https://peg-wc.coryg.com/) for guides and demos. If you
use AI coding agents with `peg-wc`, see [SKILL.md](https://github.com/cgagliardi/peg-wc/blob/main/SKILL.md).

---

## Contributing

> Agent instructions: [AGENTS.md](https://github.com/cgagliardi/peg-wc/blob/main/AGENTS.md)

### Prerequisites

- Node.js `22.18+` (uses Node's native TypeScript support for build scripts and
  unit tests) and `npm`
- Evergreen browser baseline: Safari 16.4+, Chrome/Edge 111+, Firefox 113+

### Local Setup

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

### Common Commands

| Task                 | Command                                                                 |
| :------------------- | :---------------------------------------------------------------------- |
| **Dev / Playground** | `npm run dev` (serves `docs/` at `http://127.0.0.1:4173/`)              |
| **Build**            | `npm run build` (`esbuild` bundles + `.d.ts` + theme CSS + size report) |
| **Typecheck**        | `npm run typecheck` (`tsc --noEmit`)                                    |
| **Unit Tests**       | `npm run test:unit` (`node --test` on `tests/unit/`)                    |
| **E2E & A11y Tests** | `npm run test:e2e` (`playwright test` w/ `@axe-core/playwright`)        |
| **All Tests**        | `npm test`                                                              |

### Project Layout

- `AGENTS.md` — Collaboration rules, guardrails, and verification gates for
  coding agents
- `.agents/` — Project skills for coding agents

## License

MIT — see [LICENSE](https://github.com/cgagliardi/peg-wc/blob/main/LICENSE). Theme color scales are derived from
[Radix Colors](https://www.radix-ui.com/colors); see
[THIRD_PARTY_NOTICES.md](https://github.com/cgagliardi/peg-wc/blob/main/THIRD_PARTY_NOTICES.md).
