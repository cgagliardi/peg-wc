/**
 * Supported Radix Colors neutral scales used for backgrounds, surfaces, text, and borders.
 */
export type RadixNeutralScale = 'slate' | 'gray' | 'mauve' | 'sage' | 'olive' | 'sand';

/**
 * Supported Radix Colors accent scales used for primary actions, accent text, and focus rings.
 */
export type RadixAccentScale = 'slate' | 'blue' | 'indigo' | 'green' | 'red' | 'amber' | 'violet';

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
 * Configuration mapping a theme name to Radix Colors scales and contrast foregrounds.
 */
export interface ThemePreset {
  readonly name: string;
  readonly neutral: RadixNeutralScale;
  readonly accent: RadixAccentScale;
  readonly accentContrastLight: string;
  readonly accentContrastDark: string;
  readonly danger?: RadixDangerScale;
}

/**
 * Default theme emitted into `dist/theme.css`.
 *
 * Uses `indigo` because Radix `indigo9` (`#3e63dd`) provides 5.21:1 WCAG AA
 * contrast with `#ffffff` text in both light and dark modes, whereas Radix
 * `blue9` (`#0090ff`) is only 3.26:1.
 */
export const DEFAULT_THEME: ThemePreset = {
  name: 'default',
  neutral: 'slate',
  accent: 'indigo',
  accentContrastLight: '#ffffff',
  accentContrastDark: '#ffffff',
  danger: 'red',
};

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
