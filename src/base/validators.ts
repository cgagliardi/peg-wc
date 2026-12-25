/** Valid values for `<peg-button>`'s `type` attribute. */
export const BUTTON_TYPES = ['button', 'submit', 'reset'] as const;

/** Union of valid `<peg-button>` `type` values. */
export type ButtonType = (typeof BUTTON_TYPES)[number];

/** Raw attribute snapshot used to validate `<peg-button>`. */
export interface ButtonAttributeSnapshot {
  /** Raw `href` attribute (`null` when absent). */
  readonly href: string | null;
  /** Raw `type` attribute (`null` when absent; must not be pre-defaulted). */
  readonly type: string | null;
  /** Whether the `disabled` attribute is present. */
  readonly disabled: boolean;
}

/**
 * Validates that an optional attribute value belongs to `allowed`.
 * Returns an error message when invalid, or `null` when valid.
 */
export function validateEnum(
  tag: string,
  attr: string,
  value: string | null,
  allowed: readonly string[],
): string | null {
  if (value === null || allowed.includes(value)) {
    return null;
  }
  return `<${tag}>: invalid "${attr}" value "${value}". Expected one of: ${allowed.join(', ')}.`;
}

/**
 * Validates that a numeric range has `min < max` when both are finite numbers.
 * Returns an error message when invalid, or `null` when valid.
 */
export function validateRange(tag: string, min: number, max: number): string | null {
  if (Number.isFinite(min) && Number.isFinite(max) && min >= max) {
    return `<${tag}>: "min" (${min}) must be less than "max" (${max}).`;
  }
  return null;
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
