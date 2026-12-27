import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import radixColors from '@radix-ui/colors';
import { transform } from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_THEMES_DIR = path.join(ROOT_DIR, 'dist', 'themes');

/**
 * MIT attribution header preserved as a legal comment (`/*!`) through CSS minification.
 */
const RADIX_HEADER = `/*!
 * Color scales derived from Radix Colors (https://www.radix-ui.com/colors)
 * Copyright (c) 2022-present WorkOS. Licensed under the MIT License.
 */
`;

interface ThemePreset {
  readonly name: string;
  readonly neutral: 'slate' | 'gray' | 'mauve' | 'sage' | 'olive' | 'sand';
  readonly accent: 'slate' | 'blue' | 'indigo' | 'green' | 'red' | 'amber' | 'violet';
  readonly accentContrastLight: string;
  readonly accentContrastDark: string;
}

/**
 * Built-in Radix Colors theme presets emitted to `dist/themes/*.css`.
 */
export const THEME_PRESETS: readonly ThemePreset[] = [
  { name: 'slate', neutral: 'slate', accent: 'slate', accentContrastLight: '#ffffff', accentContrastDark: '#111113' },
  { name: 'blue', neutral: 'slate', accent: 'blue', accentContrastLight: '#ffffff', accentContrastDark: '#ffffff' },
  { name: 'indigo', neutral: 'slate', accent: 'indigo', accentContrastLight: '#ffffff', accentContrastDark: '#ffffff' },
  { name: 'green', neutral: 'sage', accent: 'green', accentContrastLight: '#ffffff', accentContrastDark: '#ffffff' },
  { name: 'red', neutral: 'mauve', accent: 'red', accentContrastLight: '#ffffff', accentContrastDark: '#ffffff' },
  { name: 'amber', neutral: 'sand', accent: 'amber', accentContrastLight: '#21201c', accentContrastDark: '#21201c' },
  { name: 'violet', neutral: 'mauve', accent: 'violet', accentContrastLight: '#ffffff', accentContrastDark: '#ffffff' },
];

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

function buildPresetCss(preset: ThemePreset): string {
  const lightNeutral = getScale(preset.neutral);
  const darkNeutral = getScale(`${preset.neutral}Dark`);
  const lightAccent = getScale(preset.accent);
  const darkAccent = getScale(`${preset.accent}Dark`);

  const n = preset.neutral;
  const a = preset.accent;

  const lightDecls = `  --peg-color-bg: ${step(lightNeutral, n, 1)};
  --peg-color-surface: ${step(lightNeutral, n, 2)};
  --peg-color-text: ${step(lightNeutral, n, 12)};
  --peg-color-text-muted: ${step(lightNeutral, n, 11)};
  --peg-color-border: ${step(lightNeutral, n, 7)};
  --peg-color-accent: ${step(lightAccent, a, 9)};
  --peg-color-accent-contrast: ${preset.accentContrastLight};
  --peg-color-accent-text: ${step(lightAccent, a, 11)};
  --peg-color-focus: ${step(lightAccent, a, 8)};`;

  const darkDecls = `  --peg-color-bg: ${step(darkNeutral, n, 1)};
  --peg-color-surface: ${step(darkNeutral, n, 2)};
  --peg-color-text: ${step(darkNeutral, n, 12)};
  --peg-color-text-muted: ${step(darkNeutral, n, 11)};
  --peg-color-border: ${step(darkNeutral, n, 7)};
  --peg-color-accent: ${step(darkAccent, a, 9)};
  --peg-color-accent-contrast: ${preset.accentContrastDark};
  --peg-color-accent-text: ${step(darkAccent, a, 11)};
  --peg-color-focus: ${step(darkAccent, a, 8)};`;

  return `:root {
  --peg-color-bg: light-dark(${step(lightNeutral, n, 1)}, ${step(darkNeutral, n, 1)});
  --peg-color-surface: light-dark(${step(lightNeutral, n, 2)}, ${step(darkNeutral, n, 2)});
  --peg-color-text: light-dark(${step(lightNeutral, n, 12)}, ${step(darkNeutral, n, 12)});
  --peg-color-text-muted: light-dark(${step(lightNeutral, n, 11)}, ${step(darkNeutral, n, 11)});
  --peg-color-border: light-dark(${step(lightNeutral, n, 7)}, ${step(darkNeutral, n, 7)});
  --peg-color-accent: light-dark(${step(lightAccent, a, 9)}, ${step(darkAccent, a, 9)});
  --peg-color-accent-contrast: light-dark(${preset.accentContrastLight}, ${preset.accentContrastDark});
  --peg-color-accent-text: light-dark(${step(lightAccent, a, 11)}, ${step(darkAccent, a, 11)});
  --peg-color-focus: light-dark(${step(lightAccent, a, 8)}, ${step(darkAccent, a, 8)});
}
@supports not (color: light-dark(white, black)) {
  :root {
${lightDecls}
  }
  @media (prefers-color-scheme: dark) {
    :root:not([data-peg-theme='light']) {
${darkDecls}
    }
  }
  :root[data-peg-theme='dark'] {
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
