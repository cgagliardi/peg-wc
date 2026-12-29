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

const NON_NEGATIVE_INT_RE = /^\d+$/;
const POSITIVE_INT_RE = /^[1-9]\d*$/;

/** Validates optional `minlength`/`maxlength` integer bounds. */
export function validateLengthBounds(
  tag: string,
  minlength: string | null,
  maxlength: string | null,
): string | null {
  if (minlength !== null && !NON_NEGATIVE_INT_RE.test(minlength)) {
    return `<${tag}>: "minlength" must be a non-negative integer (got "${minlength}").`;
  }
  if (maxlength !== null && !NON_NEGATIVE_INT_RE.test(maxlength)) {
    return `<${tag}>: "maxlength" must be a non-negative integer (got "${maxlength}").`;
  }
  if (minlength !== null && maxlength !== null) {
    const minVal = Number(minlength);
    const maxVal = Number(maxlength);
    if (minVal > maxVal) {
      return `<${tag}>: "minlength" (${minVal}) cannot be greater than "maxlength" (${maxVal}).`;
    }
  }
  return null;
}

/** Validates an optional positive integer attribute. */
export function validatePositiveInt(tag: string, attr: string, value: string | null): string | null {
  if (value !== null && !POSITIVE_INT_RE.test(value)) {
    return `<${tag}>: "${attr}" must be a positive integer (got "${value}").`;
  }
  return null;
}

/** Parses a required finite numeric attribute or returns a validation error message. */
export function parseFiniteBound(tag: string, attr: string, raw: string): number | string {
  const trimmed = raw.trim();
  const value = trimmed === '' ? Number.NaN : Number(trimmed);
  if (!Number.isFinite(value)) {
    return `<${tag}>: "${attr}" must be a finite number (got "${raw}").`;
  }
  return value;
}
