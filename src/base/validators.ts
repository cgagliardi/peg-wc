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

/** Valid values for `<peg-input>`'s `type` attribute (text/value entry only). */
export const INPUT_TYPES = [
  'text',
  'email',
  'password',
  'search',
  'tel',
  'url',
  'number',
  'date',
  'time',
  'datetime-local',
  'month',
  'week',
] as const;

/** Union of valid `<peg-input>` `type` values. */
export type InputType = (typeof INPUT_TYPES)[number];

/** Valid values for `<peg-textarea>`'s `wrap` attribute. */
export const TEXTAREA_WRAPS = ['soft', 'hard'] as const;

/** Union of valid `<peg-textarea>` `wrap` values. */
export type TextareaWrap = (typeof TEXTAREA_WRAPS)[number];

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

/** Raw attribute snapshot used to validate `<peg-input>`. */
export interface InputAttributeSnapshot {
  readonly type: string | null;
  readonly minlength: string | null;
  readonly maxlength: string | null;
  readonly min: string | null;
  readonly max: string | null;
  readonly step: string | null;
}

/** Raw attribute snapshot used to validate `<peg-textarea>`. */
export interface TextareaAttributeSnapshot {
  readonly wrap: string | null;
  readonly minlength: string | null;
  readonly maxlength: string | null;
  readonly rows: string | null;
  readonly cols: string | null;
}

/** Raw attribute snapshot used to validate `<peg-select>`. */
export interface SelectAttributeSnapshot {
  readonly multiple: boolean;
}

/** Raw attribute snapshot used to validate `<peg-slider>`. */
export interface SliderAttributeSnapshot {
  readonly min: string | null;
  readonly max: string | null;
  readonly step: string | null;
}

/** Raw attribute snapshot used to validate `<peg-date-picker>`. */
export interface DatePickerAttributeSnapshot {
  readonly min: string | null;
  readonly max: string | null;
}

const INPUT_TYPE_HINTS: Record<string, string> = {
  checkbox: 'Use <peg-checkbox> instead.',
  radio: 'Use <peg-radio> instead.',
  range: 'Use <peg-slider> instead.',
  button: 'Use <peg-button> instead.',
  submit: 'Use <peg-button type="submit"> instead.',
  reset: 'Use <peg-button type="reset"> instead.',
};

const NON_NEGATIVE_INT_RE = /^\d+$/;
const POSITIVE_INT_RE = /^[1-9]\d*$/;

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

function validateLengthBounds(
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

function validatePositiveInt(tag: string, attr: string, value: string | null): string | null {
  if (value !== null && !POSITIVE_INT_RE.test(value)) {
    return `<${tag}>: "${attr}" must be a positive integer (got "${value}").`;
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

/**
 * Validates attribute combinations on `<peg-toggle-button>`.
 */
export function validateToggleButtonAttributes(attrs: ToggleButtonAttributeSnapshot): string | null {
  return validateEnum('peg-toggle-button', 'variant', attrs.variant, TOGGLE_BUTTON_VARIANTS);
}

/**
 * Validates attribute combinations on `<peg-input>`.
 */
export function validateInputAttributes(attrs: InputAttributeSnapshot): string | null {
  if (attrs.type !== null && !INPUT_TYPES.includes(attrs.type as InputType)) {
    const hint = INPUT_TYPE_HINTS[attrs.type];
    const base = validateEnum('peg-input', 'type', attrs.type, INPUT_TYPES)!;
    return hint ? `${base} ${hint}` : base;
  }

  const lengthError = validateLengthBounds('peg-input', attrs.minlength, attrs.maxlength);
  if (lengthError) {
    return lengthError;
  }

  if (attrs.type === 'number' && attrs.min !== null && attrs.max !== null) {
    const minVal = Number(attrs.min);
    const maxVal = Number(attrs.max);
    if (Number.isFinite(minVal) && Number.isFinite(maxVal) && minVal > maxVal) {
      return `<peg-input>: "min" (${minVal}) cannot be greater than "max" (${maxVal}).`;
    }
  }

  if (attrs.step !== null && attrs.step !== 'any') {
    const stepVal = Number(attrs.step);
    if (!Number.isFinite(stepVal) || stepVal <= 0) {
      return `<peg-input>: "step" must be "any" or a positive number (got "${attrs.step}").`;
    }
  }

  return null;
}

/**
 * Validates attribute combinations on `<peg-textarea>`.
 */
export function validateTextareaAttributes(attrs: TextareaAttributeSnapshot): string | null {
  const wrapError = validateEnum('peg-textarea', 'wrap', attrs.wrap, TEXTAREA_WRAPS);
  if (wrapError) {
    return wrapError;
  }

  const lengthError = validateLengthBounds('peg-textarea', attrs.minlength, attrs.maxlength);
  if (lengthError) {
    return lengthError;
  }

  return (
    validatePositiveInt('peg-textarea', 'rows', attrs.rows) ??
    validatePositiveInt('peg-textarea', 'cols', attrs.cols)
  );
}

/**
 * Validates attribute combinations on `<peg-select>`.
 */
export function validateSelectAttributes(attrs: SelectAttributeSnapshot): string | null {
  if (attrs.multiple) {
    return '<peg-select>: "multiple" is not supported in v1.';
  }
  return null;
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function isValidIsoDateString(raw: string): boolean {
  const match = ISO_DATE_RE.exec(raw.trim());
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 100 || month < 1 || month > 12 || day < 1) {
    return false;
  }
  return day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Validates `min` and `max` ISO date attributes on `<peg-date-picker>`.
 */
export function validateDatePickerAttributes(attrs: DatePickerAttributeSnapshot): string | null {
  const minRaw = attrs.min?.trim() ?? '';
  const maxRaw = attrs.max?.trim() ?? '';

  if (minRaw !== '' && !isValidIsoDateString(minRaw)) {
    return `<peg-date-picker>: invalid "min" date "${attrs.min}". Expected YYYY-MM-DD.`;
  }
  if (maxRaw !== '' && !isValidIsoDateString(maxRaw)) {
    return `<peg-date-picker>: invalid "max" date "${attrs.max}". Expected YYYY-MM-DD.`;
  }
  if (minRaw !== '' && maxRaw !== '' && minRaw > maxRaw) {
    return `<peg-date-picker>: "min" (${minRaw}) cannot be greater than "max" (${maxRaw}).`;
  }
  return null;
}

function parseFiniteBound(tag: string, attr: string, raw: string): number | string {
  const trimmed = raw.trim();
  const value = trimmed === '' ? Number.NaN : Number(trimmed);
  if (!Number.isFinite(value)) {
    return `<${tag}>: "${attr}" must be a finite number (got "${raw}").`;
  }
  return value;
}

/**
 * Validates attribute combinations on `<peg-slider>`.
 */
export function validateSliderAttributes(attrs: SliderAttributeSnapshot): string | null {
  const minVal = attrs.min === null ? 0 : parseFiniteBound('peg-slider', 'min', attrs.min);
  if (typeof minVal === 'string') {
    return minVal;
  }

  const maxVal = attrs.max === null ? 100 : parseFiniteBound('peg-slider', 'max', attrs.max);
  if (typeof maxVal === 'string') {
    return maxVal;
  }

  const rangeError = validateRange('peg-slider', minVal, maxVal);
  if (rangeError) {
    return rangeError;
  }

  if (attrs.step !== null && attrs.step !== 'any') {
    const stepVal = Number(attrs.step);
    if (!Number.isFinite(stepVal) || stepVal <= 0) {
      return `<peg-slider>: "step" must be "any" or a positive number (got "${attrs.step}").`;
    }
  }

  return null;
}

function decimalPlaces(value: number): number {
  const str = String(value);
  const expIdx = str.indexOf('e-');
  if (expIdx !== -1) {
    const baseDecimals = str.includes('.') ? str.slice(str.indexOf('.') + 1, expIdx).length : 0;
    return baseDecimals + Number(str.slice(expIdx + 2));
  }
  const dotIdx = str.indexOf('.');
  return dotIdx === -1 ? 0 : str.length - dotIdx - 1;
}

/**
 * Clamps a slider value to `[min, max]` and snaps it to `step` when finite and positive.
 */
export function clampSliderValue(
  value: number,
  min: number,
  max: number,
  step: number | 'any' = 1,
): number {
  const clamped = Math.min(max, Math.max(min, value));
  if (step === 'any' || !Number.isFinite(step) || step <= 0) {
    return clamped;
  }
  const snapped = min + Math.round((clamped - min) / step) * step;
  const bounded = Math.min(max, Math.max(min, snapped));
  const precision = Math.max(decimalPlaces(min), decimalPlaces(step));
  return Number(bounded.toFixed(precision));
}
