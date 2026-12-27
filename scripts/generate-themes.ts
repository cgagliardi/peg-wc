import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import radixColors from '@radix-ui/colors';
import { transform } from 'esbuild';
import {
  DEFAULT_THEME,
  RADIX_TOKEN_STEPS,
  THEME_PRESETS,
  type ThemePreset,
} from '../src/themes/presets.ts';

export { DEFAULT_THEME, THEME_PRESETS };

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_THEMES_DIR = path.join(ROOT_DIR, 'dist', 'themes');

/**
 * MIT attribution header preserved as a legal comment (`/*!`) through CSS minification.
 */
export const RADIX_HEADER = `/*!
 * Color scales derived from Radix Colors (https://www.radix-ui.com/colors)
 * Copyright (c) 2022-present WorkOS. Licensed under the MIT License.
 */
`;

type RadixScale = Record<string, string>;

function getScale(scaleName: string): RadixScale {
  const scale = (radixColors as unknown as Record<string, RadixScale | undefined>)[scaleName];
  if (!scale) {
    throw new Error(`Unknown @radix-ui/colors scale: ${scaleName}`);
  }
  return scale;
}

function step(scale: RadixScale, scaleKey: string, num: number): string {
  const value = scale[`${scaleKey}${num}`];
  if (!value) {
    throw new Error(`Missing step ${scaleKey}${num} in Radix scale`);
  }
  return value;
}

/**
 * Builds `:root` `light-dark()` declarations and March 2023 fallback rules for a theme preset.
 */
export function buildPresetCss(preset: ThemePreset): string {
  const lightNeutral = getScale(preset.neutral);
  const darkNeutral = getScale(`${preset.neutral}Dark`);
  const lightAccent = getScale(preset.accent);
  const darkAccent = getScale(`${preset.accent}Dark`);
  const lightDanger = preset.danger ? getScale(preset.danger) : null;
  const darkDanger = preset.danger ? getScale(`${preset.danger}Dark`) : null;

  const n = preset.neutral;
  const a = preset.accent;
  const d = preset.danger;
  const s = RADIX_TOKEN_STEPS;

  const pairs: (readonly [string, string, string])[] = [
    ['--peg-color-bg', step(lightNeutral, n, s.bg), step(darkNeutral, n, s.bg)],
    ['--peg-color-surface', step(lightNeutral, n, s.surface), step(darkNeutral, n, s.surface)],
    ['--peg-color-text', step(lightNeutral, n, s.text), step(darkNeutral, n, s.text)],
    ['--peg-color-text-muted', step(lightNeutral, n, s.textMuted), step(darkNeutral, n, s.textMuted)],
    ['--peg-color-border', step(lightNeutral, n, s.border), step(darkNeutral, n, s.border)],
    ['--peg-color-accent', step(lightAccent, a, s.accent), step(darkAccent, a, s.accent)],
    ['--peg-color-accent-contrast', preset.accentContrastLight, preset.accentContrastDark],
    ['--peg-color-accent-text', step(lightAccent, a, s.accentText), step(darkAccent, a, s.accentText)],
    ['--peg-color-focus', step(lightAccent, a, s.focus), step(darkAccent, a, s.focus)],
  ];
  if (d && lightDanger && darkDanger) {
    pairs.push([
      '--peg-color-danger',
      step(lightDanger, d, s.dangerLight),
      step(darkDanger, d, s.dangerDark),
    ]);
  }

  const lightDarkDecls = pairs
    .map(([token, light, dark]) => `  ${token}: light-dark(${light}, ${dark});`)
    .join('\n');
  const lightDecls = pairs.map(([token, light]) => `    ${token}: ${light};`).join('\n');
  const darkDecls = pairs.map(([token, , dark]) => `    ${token}: ${dark};`).join('\n');
  const mediaDarkDecls = pairs.map(([token, , dark]) => `      ${token}: ${dark};`).join('\n');

  return `:root {
${lightDarkDecls}
}
@supports not (color: light-dark(white, black)) {
  :where(:root, [data-peg-theme='light'], [data-peg-theme='system']) {
${lightDecls}
  }
  @media (prefers-color-scheme: dark) {
    :where(:root:not([data-peg-theme='light']), [data-peg-theme='system']) {
${mediaDarkDecls}
    }
  }
  :where([data-peg-theme='dark']) {
${darkDecls}
  }
}`;
}

/**
 * Generates minified Radix Colors preset stylesheets in `dist/themes/*.css`.
 */
export async function generateThemes(outDir = DIST_THEMES_DIR): Promise<string[]> {
  await mkdir(outDir, { recursive: true });
  const written: string[] = [];

  for (const preset of THEME_PRESETS) {
    const rawCss = buildPresetCss(preset);
    const { code } = await transform(rawCss, { loader: 'css', minify: true });
    const outPath = path.join(outDir, `${preset.name}.css`);
    await writeFile(outPath, `${RADIX_HEADER}${code}`, 'utf8');
    written.push(outPath);
  }

  return written;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = await generateThemes();
  console.log(`Generated ${files.length} theme presets in dist/themes/`);
}
