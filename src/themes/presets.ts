/**
 * Supported Radix Colors neutral scales used for backgrounds, surfaces, text, and borders.
 */
export type RadixNeutralScale = 'gray' | 'mauve' | 'slate' | 'sage' | 'olive' | 'sand';

/**
 * All 31 Radix Colors base scales (25 colors + 6 neutrals) used for theme presets.
 */
export type RadixAccentScale =
  | 'tomato'
  | 'red'
  | 'ruby'
  | 'crimson'
  | 'pink'
  | 'plum'
  | 'purple'
  | 'violet'
  | 'iris'
  | 'indigo'
  | 'blue'
  | 'cyan'
  | 'teal'
  | 'jade'
  | 'green'
  | 'grass'
  | 'bronze'
  | 'gold'
  | 'brown'
  | 'orange'
  | 'amber'
  | 'yellow'
  | 'lime'
  | 'mint'
  | 'sky'
  | RadixNeutralScale;

/**
 * Supported Radix Colors danger scales used for invalid and destructive states.
 */
export type RadixDangerScale = 'red' | 'crimson' | 'ruby';

/**
 * Radix Colors step mapping for `--peg-color-*` custom properties.
 *
 * Uses step 11 for light danger and step 10 for dark danger so error text and
 * borders maintain >= 4.5:1 WCAG AA contrast on both `bg` (step 1) and
 * `surface` (step 2); `redDark9` falls to 4.49:1 on `slateDark2`.
 */
export const RADIX_TOKEN_STEPS = {
  bg: 1,
  surface: 2,
  text: 12,
  textMuted: 11,
  border: 7,
  accent: 9,
  accentText: 11,
  focus: 8,
  dangerLight: 11,
  dangerDark: 10,
} as const;

/**
 * Configuration mapping a Radix Colors theme name to its neutral/accent scales.
 */
export interface ThemePreset {
  readonly name: RadixAccentScale;
  readonly neutral: RadixNeutralScale;
  readonly accent: RadixAccentScale;
  readonly group: 'color' | 'neutral';
  /** True for Radix's 5 bright scales (`amber`, `yellow`, `lime`, `mint`, `sky`) that pair step 9 with dark foreground text. */
  readonly bright?: boolean;
  readonly danger?: RadixDangerScale;
}

/**
 * Default theme emitted into `dist/theme.css`.
 */
export const DEFAULT_THEME: ThemePreset = {
  name: 'green',
  neutral: 'sage',
  accent: 'green',
  group: 'color',
  danger: 'red',
};

/**
 * All 31 Radix Colors theme presets emitted to `dist/themes/*.css`, ordered by spectrum.
 */
export const THEME_PRESETS: readonly ThemePreset[] = [
  // Colors (25) — natural neutral pairings per Radix Colors guidance.
  { name: 'tomato', neutral: 'mauve', accent: 'tomato', group: 'color' },
  { name: 'red', neutral: 'mauve', accent: 'red', group: 'color' },
  { name: 'ruby', neutral: 'mauve', accent: 'ruby', group: 'color' },
  { name: 'crimson', neutral: 'mauve', accent: 'crimson', group: 'color' },
  { name: 'pink', neutral: 'mauve', accent: 'pink', group: 'color' },
  { name: 'plum', neutral: 'mauve', accent: 'plum', group: 'color' },
  { name: 'purple', neutral: 'mauve', accent: 'purple', group: 'color' },
  { name: 'violet', neutral: 'mauve', accent: 'violet', group: 'color' },
  { name: 'iris', neutral: 'slate', accent: 'iris', group: 'color' },
  { name: 'indigo', neutral: 'slate', accent: 'indigo', group: 'color' },
  { name: 'blue', neutral: 'slate', accent: 'blue', group: 'color' },
  { name: 'cyan', neutral: 'slate', accent: 'cyan', group: 'color' },
  { name: 'teal', neutral: 'sage', accent: 'teal', group: 'color' },
  { name: 'jade', neutral: 'sage', accent: 'jade', group: 'color' },
  { name: 'green', neutral: 'sage', accent: 'green', group: 'color' },
  { name: 'grass', neutral: 'olive', accent: 'grass', group: 'color' },
  { name: 'bronze', neutral: 'sand', accent: 'bronze', group: 'color' },
  { name: 'gold', neutral: 'sand', accent: 'gold', group: 'color' },
  { name: 'brown', neutral: 'sand', accent: 'brown', group: 'color' },
  { name: 'orange', neutral: 'sand', accent: 'orange', group: 'color' },
  { name: 'amber', neutral: 'sand', accent: 'amber', group: 'color', bright: true },
  { name: 'yellow', neutral: 'sand', accent: 'yellow', group: 'color', bright: true },
  { name: 'lime', neutral: 'olive', accent: 'lime', group: 'color', bright: true },
  { name: 'mint', neutral: 'sage', accent: 'mint', group: 'color', bright: true },
  { name: 'sky', neutral: 'slate', accent: 'sky', group: 'color', bright: true },
  // Neutrals (6)
  { name: 'gray', neutral: 'gray', accent: 'gray', group: 'neutral' },
  { name: 'mauve', neutral: 'mauve', accent: 'mauve', group: 'neutral' },
  { name: 'slate', neutral: 'slate', accent: 'slate', group: 'neutral' },
  { name: 'sage', neutral: 'sage', accent: 'sage', group: 'neutral' },
  { name: 'olive', neutral: 'olive', accent: 'olive', group: 'neutral' },
  { name: 'sand', neutral: 'sand', accent: 'sand', group: 'neutral' },
];
