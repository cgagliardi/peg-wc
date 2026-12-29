import {
  validateEnum,
  validateLengthBounds,
  validatePositiveInt,
} from '../../base/validator-helpers.ts';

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

const INPUT_TYPE_HINTS: Record<string, string> = {
  checkbox: 'Use <peg-checkbox> instead.',
  radio: 'Use <peg-radio> instead.',
  range: 'Use <peg-slider> instead.',
  button: 'Use <peg-button> instead.',
  submit: 'Use <peg-button type="submit"> instead.',
  reset: 'Use <peg-button type="reset"> instead.',
};

/** Validates attribute combinations on `<peg-input>`. */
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

/** Validates attribute combinations on `<peg-textarea>`. */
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
