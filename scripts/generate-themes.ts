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

function hexToRgb(hex: string): readonly [number, number, number] {
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ];
}

function rgbToHex(rgb: readonly [number, number, number]): string {
  return `#${rgb.map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;
}

/** Linearly mixes two `#rrggbb` hex colors by `weight` (`0..1`) of `foreground`. */
export function mixHex(foreground: string, background: string, weight: number): string {
  const fg = hexToRgb(foreground);
  const bg = hexToRgb(background);
  return rgbToHex([
    fg[0] * weight + bg[0] * (1 - weight),
    fg[1] * weight + bg[1] * (1 - weight),
    fg[2] * weight + bg[2] * (1 - weight),
  ]);
}

function relativeLuminance(hex: string): number {
  const channels = hexToRgb(hex).map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (channels[0] ?? 0) + 0.7152 * (channels[1] ?? 0) + 0.0722 * (channels[2] ?? 0);
}

/** Computes the WCAG 2.x contrast ratio between two `#rrggbb` hex colors. */
export function contrastRatio(foreground: string, background: string): number {
  const lumA = relativeLuminance(foreground);
  const lumB = relativeLuminance(background);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

function meetsAccentTextContrast(candidate: string, bg: string, surface: string): boolean {
  const minRatio = 4.6;
  return (
    contrastRatio(candidate, bg) >= minRatio &&
    contrastRatio(candidate, surface) >= minRatio &&
    contrastRatio(candidate, mixHex(candidate, bg, 0.14)) >= minRatio &&
    contrastRatio(candidate, mixHex(candidate, surface, 0.14)) >= minRatio
  );
}

function resolveAccentText(step11: string, step12: string, bg: string, surface: string): string {
  if (meetsAccentTextContrast(step11, bg, surface)) {
    return step11;
  }
  // Radix light step 11 can dip under 4.5:1 on tinted surface (step 2) and on
  // <peg-button variant="secondary">'s 14% tint; nudge toward step 12 to preserve hue.
  for (let t = 1; t <= 100; t += 1) {
    const candidate = mixHex(step12, step11, t / 100);
    if (meetsAccentTextContrast(candidate, bg, surface)) {
      return candidate;
    }
  }
  throw new Error(`Unable to resolve WCAG AA accent-text between ${step11} and ${step12}`);
}

function resolveAccentTokens(
  preset: ThemePreset,
  lightNeutral: RadixScale,
  lightAccent: RadixScale,
  darkAccent: RadixScale,
): {
  accentLight: string;
  accentDark: string;
  accentContrastLight: string;
  accentContrastDark: string;
} {
  const s = RADIX_TOKEN_STEPS;
  if (preset.bright) {
    const darkFg = step(lightNeutral, preset.neutral, s.text);
    return {
      accentLight: step(lightAccent, preset.accent, s.accent),
      accentDark: step(darkAccent, preset.accent, s.accent),
      accentContrastLight: darkFg,
      accentContrastDark: darkFg,
    };
  }

  let accentLight: string | null = null;
  for (const candidateStep of [9, 10, 11]) {
    const candidate = step(lightAccent, preset.accent, candidateStep);
    if (contrastRatio('#ffffff', candidate) >= 4.5) {
      accentLight = candidate;
      break;
    }
  }
  if (!accentLight) {
    throw new Error(`No WCAG AA accent step (9-11) found for white text on ${preset.accent}`);
  }

  const darkStep9 = step(darkAccent, preset.accent, s.accent);
  // Radix dark steps 10-11 lighten instead of darken, so reuse the accessible light step when dark9 is below 4.5:1.
  const accentDark = contrastRatio('#ffffff', darkStep9) >= 4.5 ? darkStep9 : accentLight;

  return {
    accentLight,
    accentDark,
    accentContrastLight: '#ffffff',
    accentContrastDark: '#ffffff',
  };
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
  const bgLight = step(lightNeutral, n, s.bg);
  const bgDark = step(darkNeutral, n, s.bg);
  const surfaceLight = step(lightNeutral, n, s.surface);
  const surfaceDark = step(darkNeutral, n, s.surface);
  const accent = resolveAccentTokens(preset, lightNeutral, lightAccent, darkAccent);
  const accentTextLight = resolveAccentText(
    step(lightAccent, a, s.accentText),
    step(lightAccent, a, s.text),
    bgLight,
    surfaceLight,
  );
  const accentTextDark = resolveAccentText(
    step(darkAccent, a, s.accentText),
    step(darkAccent, a, s.text),
    bgDark,
    surfaceDark,
  );

  const pairs: (readonly [string, string, string])[] = [
    ['--peg-color-bg', bgLight, bgDark],
    ['--peg-color-surface', surfaceLight, surfaceDark],
    ['--peg-color-text', step(lightNeutral, n, s.text), step(darkNeutral, n, s.text)],
    ['--peg-color-text-muted', step(lightNeutral, n, s.textMuted), step(darkNeutral, n, s.textMuted)],
    ['--peg-color-border', step(lightNeutral, n, s.border), step(darkNeutral, n, s.border)],
    ['--peg-color-accent', accent.accentLight, accent.accentDark],
    ['--peg-color-accent-contrast', accent.accentContrastLight, accent.accentContrastDark],
    ['--peg-color-accent-text', accentTextLight, accentTextDark],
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
    const { code } = await transform(rawCss, {
      loader: 'css',
      minify: true,
      target: ['chrome111', 'firefox113', 'safari16.4'],
    });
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
