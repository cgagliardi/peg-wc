import { validateEnum } from '../../base/validator-helpers.ts';

/** Valid values for `<peg-button>`'s `type` attribute. */
export const BUTTON_TYPES = ['button', 'submit', 'reset'] as const;

/** Union of valid `<peg-button>` `type` values. */
export type ButtonType = (typeof BUTTON_TYPES)[number];

/** Valid values for `<peg-button>`'s `variant` attribute. */
export const BUTTON_VARIANTS = ['primary', 'secondary', 'outline', 'ghost'] as const;

/** Union of valid `<peg-button>` `variant` values. */
export type ButtonVariant = (typeof BUTTON_VARIANTS)[number];

/** Valid values for `<peg-toggle-button>`'s `variant` attribute. */
export const TOGGLE_BUTTON_VARIANTS = ['outline', 'ghost'] as const;

/** Union of valid `<peg-toggle-button>` `variant` values. */
export type ToggleButtonVariant = (typeof TOGGLE_BUTTON_VARIANTS)[number];

/** Raw attribute snapshot used to validate `<peg-button>`. */
export interface ButtonAttributeSnapshot {
  /** Raw `href` attribute (`null` when absent). */
  readonly href: string | null;
  /** Raw `type` attribute (`null` when absent; must not be pre-defaulted). */
  readonly type: string | null;
  /** Raw `variant` attribute (`null` when absent). */
  readonly variant: string | null;
  /** Whether the `disabled` attribute is present. */
  readonly disabled: boolean;
}

/** Raw attribute snapshot used to validate `<peg-toggle-button>`. */
export interface ToggleButtonAttributeSnapshot {
  /** Raw `variant` attribute (`null` when absent). */
  readonly variant: string | null;
}

/**
 * Validates attribute combinations on `<peg-button>`.
 * `attrs.type` must be the raw attribute (`null` when omitted) so `<peg-button href="/home">`
 * stays valid even though non-link buttons default to `type="submit"`.
 */
export function validateButtonAttributes(attrs: ButtonAttributeSnapshot): string | null {
  const typeError = validateEnum('peg-button', 'type', attrs.type, BUTTON_TYPES);
  if (typeError) {
    return typeError;
  }

  const variantError = validateEnum('peg-button', 'variant', attrs.variant, BUTTON_VARIANTS);
  if (variantError) {
    return variantError;
  }

  if (attrs.href !== null) {
    if (attrs.type === 'submit' || attrs.type === 'reset') {
      return `<peg-button>: cannot combine "href" with type="${attrs.type}". Links cannot submit or reset forms.`;
    }
    if (attrs.disabled) {
      return '<peg-button>: cannot combine "href" with "disabled". Anchor elements do not support disabled.';
    }
  }

  return null;
}

/** Validates attribute combinations on `<peg-toggle-button>`. */
export function validateToggleButtonAttributes(attrs: ToggleButtonAttributeSnapshot): string | null {
  return validateEnum('peg-toggle-button', 'variant', attrs.variant, TOGGLE_BUTTON_VARIANTS);
}
