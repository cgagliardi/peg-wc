import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import radixColors from '@radix-ui/colors';
import { buildPresetCss } from '../../scripts/generate-themes.ts';
import { DEFAULT_THEME, THEME_PRESETS } from '../../src/themes/presets.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE_CSS_PATH = path.resolve(__dirname, '..', '..', 'src', 'themes', 'base.css');

const PRESET_COLOR_TOKENS = [
  '--peg-color-bg',
  '--peg-color-surface',
  '--peg-color-text',
  '--peg-color-text-muted',
  '--peg-color-border',
  '--peg-color-accent',
  '--peg-color-accent-contrast',
  '--peg-color-accent-text',
  '--peg-color-focus',
] as const;

const DEFAULT_COLOR_TOKENS = [...PRESET_COLOR_TOKENS, '--peg-color-danger'] as const;

const HEX_PATTERN = /^#[0-9a-f]{6}$/i;

function parseLightDarkTokens(css: string): Map<string, { light: string; dark: string }> {
  const tokens = new Map<string, { light: string; dark: string }>();
  const re = /(--peg-color-[a-z-]+):\s*light-dark\((#[0-9a-f]{6}),\s*(#[0-9a-f]{6})\);/gi;
  for (const match of css.matchAll(re)) {
    const [, name, light, dark] = match;
    if (name && light && dark) {
      tokens.set(name, { light, dark });
    }
  }
  return tokens;
}

function hexToRgb(hex: string): readonly [number, number, number] {
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ];
}

function mixHex(foreground: string, background: string, weight: number): string {
  const fg = hexToRgb(foreground);
  const bg = hexToRgb(background);
  const mixed = [
    fg[0] * weight + bg[0] * (1 - weight),
    fg[1] * weight + bg[1] * (1 - weight),
    fg[2] * weight + bg[2] * (1 - weight),
  ];
  return `#${mixed.map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;
}

function relativeLuminance(hex: string): number {
  const channels = hexToRgb(hex).map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (channels[0] ?? 0) + 0.7152 * (channels[1] ?? 0) + 0.0722 * (channels[2] ?? 0);
}

function contrastRatio(foreground: string, background: string): number {
  const lumA = relativeLuminance(foreground);
  const lumB = relativeLuminance(background);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

function getRadixBaseScales(): string[] {
  const keys = Object.keys(radixColors);
  return keys
    .filter((key) => !/(Dark|A|P3|P3A)$/.test(key) && keys.includes(`${key}Dark`))
    .sort();
}

describe('buildPresetCss', () => {
  it('defaults to green (sage + green + red) and emits all 10 color tokens', () => {
    assert.equal(DEFAULT_THEME.name, 'green');
    assert.equal(DEFAULT_THEME.neutral, 'sage');
    assert.equal(DEFAULT_THEME.accent, 'green');
    assert.equal(DEFAULT_THEME.danger, 'red');

    const css = buildPresetCss(DEFAULT_THEME);
    assert.ok(!css.includes('undefined'), 'generated CSS must not contain undefined values');
    assert.ok(css.includes('@supports not (color: light-dark(white, black))'));
    assert.ok(css.includes(":where(:root, [data-peg-theme='light'], [data-peg-theme='system'])"));
    assert.ok(css.includes(":where(:root:not([data-peg-theme='light']), [data-peg-theme='system'])"));
    assert.ok(css.includes(":where([data-peg-theme='dark'])"));
    assert.ok(!css.includes(":root[data-peg-theme='dark']"));

    const tokens = parseLightDarkTokens(css);
    for (const token of DEFAULT_COLOR_TOKENS) {
      const pair = tokens.get(token);
      assert.ok(pair, `missing light-dark() token ${token}`);
      assert.match(pair.light, HEX_PATTERN, `invalid light hex for ${token}`);
      assert.match(pair.dark, HEX_PATTERN, `invalid dark hex for ${token}`);
    }
  });

  it('covers all 31 Radix Colors base scales with exact names', () => {
    const expected = getRadixBaseScales();
    const actual = THEME_PRESETS.map((preset) => preset.name).sort();
    assert.equal(expected.length, 31);
    assert.deepEqual(actual, expected);
  });

  it('has unique names and emits the 9 non-danger tokens for every preset', () => {
    const seen = new Set<string>();
    for (const preset of THEME_PRESETS) {
      assert.ok(!seen.has(preset.name), `duplicate preset name: ${preset.name}`);
      seen.add(preset.name);

      const css = buildPresetCss(preset);
      assert.ok(!css.includes('undefined'), `preset "${preset.name}" contains undefined`);
      assert.ok(!css.includes('--peg-color-danger'), `preset "${preset.name}" should omit --peg-color-danger`);
      assert.ok(css.includes('@supports not (color: light-dark(white, black))'));
      assert.ok(css.includes(":where(:root, [data-peg-theme='light'], [data-peg-theme='system'])"));
      assert.ok(css.includes(":where(:root:not([data-peg-theme='light']), [data-peg-theme='system'])"));
      assert.ok(css.includes(":where([data-peg-theme='dark'])"));
      assert.ok(!css.includes(":root[data-peg-theme='dark']"));

      const tokens = parseLightDarkTokens(css);
      for (const token of PRESET_COLOR_TOKENS) {
        const pair = tokens.get(token);
        assert.ok(pair, `preset "${preset.name}" missing ${token}`);
        assert.match(pair.light, HEX_PATTERN);
        assert.match(pair.dark, HEX_PATTERN);
      }
    }
  });

  it('satisfies WCAG AA contrast (>= 4.5:1) for DEFAULT_THEME and all 31 presets in light and dark modes', () => {
    const defaultTokens = parseLightDarkTokens(buildPresetCss(DEFAULT_THEME));
    const danger = defaultTokens.get('--peg-color-danger');
    assert.ok(danger, 'DEFAULT_THEME missing --peg-color-danger');

    const pairs: readonly [string, string][] = [
      ['--peg-color-text', '--peg-color-bg'],
      ['--peg-color-text', '--peg-color-surface'],
      ['--peg-color-text-muted', '--peg-color-bg'],
      ['--peg-color-text-muted', '--peg-color-surface'],
      ['--peg-color-accent-contrast', '--peg-color-accent'],
      ['--peg-color-accent-text', '--peg-color-bg'],
      ['--peg-color-accent-text', '--peg-color-surface'],
    ];

    for (const preset of [DEFAULT_THEME, ...THEME_PRESETS]) {
      const tokens = parseLightDarkTokens(buildPresetCss(preset));
      for (const mode of ['light', 'dark'] as const) {
        for (const [fgToken, bgToken] of pairs) {
          const fg = tokens.get(fgToken)?.[mode];
          const bg = tokens.get(bgToken)?.[mode];
          assert.ok(fg && bg, `preset "${preset.name}" missing ${fgToken} or ${bgToken} for ${mode}`);
          const ratio = contrastRatio(fg, bg);
          assert.ok(
            ratio >= 4.5,
            `${preset.name} (${mode}) contrast for ${fgToken} (${fg}) on ${bgToken} (${bg}) is ${ratio.toFixed(2)}:1 (< 4.5:1)`,
          );
        }

        for (const bgToken of ['--peg-color-bg', '--peg-color-surface'] as const) {
          const bg = tokens.get(bgToken)?.[mode];
          assert.ok(bg, `preset "${preset.name}" missing ${bgToken} for ${mode}`);
          const dangerRatio = contrastRatio(danger[mode], bg);
          assert.ok(
            dangerRatio >= 4.5,
            `${preset.name} (${mode}) contrast for --peg-color-danger (${danger[mode]}) on ${bgToken} (${bg}) is ${dangerRatio.toFixed(2)}:1 (< 4.5:1)`,
          );

          const accentText = tokens.get('--peg-color-accent-text')?.[mode];
          assert.ok(accentText, `preset "${preset.name}" missing --peg-color-accent-text for ${mode}`);
          const secondaryBg = mixHex(accentText, bg, 0.14);
          const secondaryRatio = contrastRatio(accentText, secondaryBg);
          assert.ok(
            secondaryRatio >= 4.5,
            `${preset.name} (${mode}) secondary button contrast for --peg-color-accent-text (${accentText}) on 14% ${bgToken} (${secondaryBg}) is ${secondaryRatio.toFixed(2)}:1 (< 4.5:1)`,
          );
        }
      }
    }
  });

  it('defines element-agnostic data-peg-theme selectors in base.css', async () => {
    const baseCss = await readFile(BASE_CSS_PATH, 'utf8');
    assert.ok(baseCss.includes("[data-peg-theme='light']"));
    assert.ok(baseCss.includes("[data-peg-theme='dark']"));
    assert.ok(baseCss.includes("[data-peg-theme='system']"));
    assert.ok(!baseCss.includes(":root[data-peg-theme='light']"));
    assert.ok(!baseCss.includes(":root[data-peg-theme='dark']"));
    assert.ok(!baseCss.includes(":root[data-peg-theme='system']"));
  });
});
