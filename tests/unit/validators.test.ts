import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BUTTON_TYPES,
  BUTTON_VARIANTS,
  INPUT_TYPES,
  TEXTAREA_WRAPS,
  TOGGLE_BUTTON_VARIANTS,
  clampSliderValue,
  validateButtonAttributes,
  validateDatePickerAttributes,
  validateEnum,
  validateInputAttributes,
  validateRange,
  validateSelectAttributes,
  validateSliderAttributes,
  validateTextareaAttributes,
  validateToggleButtonAttributes,
} from '../../src/base/validators.ts';

describe('validateEnum', () => {
  it('accepts null and allowed values', () => {
    assert.equal(validateEnum('peg-button', 'type', null, BUTTON_TYPES), null);
    assert.equal(validateEnum('peg-button', 'type', 'button', BUTTON_TYPES), null);
    assert.equal(validateEnum('peg-button', 'type', 'submit', BUTTON_TYPES), null);
    assert.equal(validateEnum('peg-button', 'type', 'reset', BUTTON_TYPES), null);
  });

  it('rejects unknown values with a descriptive message', () => {
    const error = validateEnum('peg-button', 'type', 'menu', BUTTON_TYPES);
    assert.match(error ?? '', /<peg-button>: invalid "type" value "menu"/);
    assert.match(error ?? '', /button, submit, reset/);
  });
});

describe('validateRange', () => {
  it('accepts min strictly less than max', () => {
    assert.equal(validateRange('peg-slider', 0, 100), null);
    assert.equal(validateRange('peg-slider', -10, 0), null);
  });

  it('ignores non-finite bounds', () => {
    assert.equal(validateRange('peg-slider', Number.NaN, 10), null);
    assert.equal(validateRange('peg-slider', 0, Number.POSITIVE_INFINITY), null);
  });

  it('rejects min equal to or greater than max', () => {
    assert.match(
      validateRange('peg-slider', 10, 10) ?? '',
      /<peg-slider>: "min" \(10\) must be less than "max" \(10\)/,
    );
    assert.match(
      validateRange('peg-slider', 20, 5) ?? '',
      /<peg-slider>: "min" \(20\) must be less than "max" \(5\)/,
    );
  });
});

describe('validateButtonAttributes', () => {
  it('accepts valid button states', () => {
    assert.equal(
      validateButtonAttributes({ href: null, type: null, variant: null, disabled: false }),
      null,
    );
    assert.equal(
      validateButtonAttributes({ href: null, type: 'submit', variant: null, disabled: false }),
      null,
    );
    assert.equal(
      validateButtonAttributes({ href: null, type: 'reset', variant: null, disabled: true }),
      null,
    );
    assert.equal(
      validateButtonAttributes({ href: null, type: 'button', variant: null, disabled: true }),
      null,
    );
    for (const variant of BUTTON_VARIANTS) {
      assert.equal(
        validateButtonAttributes({ href: null, type: null, variant, disabled: false }),
        null,
      );
    }
  });

  it('accepts valid link states (including omitted type)', () => {
    assert.equal(
      validateButtonAttributes({ href: '/home', type: null, variant: null, disabled: false }),
      null,
    );
    assert.equal(
      validateButtonAttributes({ href: '/home', type: 'button', variant: null, disabled: false }),
      null,
    );
  });

  it('rejects unknown type values', () => {
    const error = validateButtonAttributes({ href: null, type: 'link', variant: null, disabled: false });
    assert.match(error ?? '', /invalid "type" value "link"/);
  });

  it('rejects unknown variant values', () => {
    const error = validateButtonAttributes({ href: null, type: null, variant: 'blank', disabled: false });
    assert.match(error ?? '', /invalid "variant" value "blank"/);
    assert.match(error ?? '', /primary, secondary, outline, ghost/);
  });

  it('rejects href combined with type="submit" or type="reset"', () => {
    assert.match(
      validateButtonAttributes({ href: '/home', type: 'submit', variant: null, disabled: false }) ?? '',
      /cannot combine "href" with type="submit"/,
    );
    assert.match(
      validateButtonAttributes({ href: '/home', type: 'reset', variant: null, disabled: false }) ?? '',
      /cannot combine "href" with type="reset"/,
    );
  });

  it('rejects href combined with disabled', () => {
    assert.match(
      validateButtonAttributes({ href: '/home', type: null, variant: null, disabled: true }) ?? '',
      /cannot combine "href" with "disabled"/,
    );
  });
});

describe('validateToggleButtonAttributes', () => {
  it('accepts null and allowed variants', () => {
    assert.equal(validateToggleButtonAttributes({ variant: null }), null);
    for (const variant of TOGGLE_BUTTON_VARIANTS) {
      assert.equal(validateToggleButtonAttributes({ variant }), null);
    }
  });

  it('rejects invalid variants with a descriptive message', () => {
    const error = validateToggleButtonAttributes({ variant: 'primary' });
    assert.match(error ?? '', /<peg-toggle-button>: invalid "variant" value "primary"/);
    assert.match(error ?? '', /outline, ghost/);
  });
});

describe('validateInputAttributes', () => {
  it('accepts supported text/value entry types and valid constraints', () => {
    assert.equal(
      validateInputAttributes({
        type: null,
        minlength: null,
        maxlength: null,
        min: null,
        max: null,
        step: null,
      }),
      null,
    );
    for (const type of INPUT_TYPES) {
      assert.equal(
        validateInputAttributes({
          type,
          minlength: '2',
          maxlength: '10',
          min: '0',
          max: '100',
          step: '0.5',
        }),
        null,
      );
    }
    assert.equal(
      validateInputAttributes({
        type: 'number',
        minlength: null,
        maxlength: null,
        min: '5',
        max: '5',
        step: 'any',
      }),
      null,
    );
  });

  it('rejects non-text types with helpful component hints', () => {
    assert.match(
      validateInputAttributes({
        type: 'checkbox',
        minlength: null,
        maxlength: null,
        min: null,
        max: null,
        step: null,
      }) ?? '',
      /<peg-checkbox>/,
    );
    assert.match(
      validateInputAttributes({
        type: 'radio',
        minlength: null,
        maxlength: null,
        min: null,
        max: null,
        step: null,
      }) ?? '',
      /<peg-radio>/,
    );
    assert.match(
      validateInputAttributes({
        type: 'range',
        minlength: null,
        maxlength: null,
        min: null,
        max: null,
        step: null,
      }) ?? '',
      /<peg-slider>/,
    );
    assert.match(
      validateInputAttributes({
        type: 'submit',
        minlength: null,
        maxlength: null,
        min: null,
        max: null,
        step: null,
      }) ?? '',
      /<peg-button type="submit">/,
    );
  });

  it('rejects invalid minlength/maxlength, number min/max, and step', () => {
    assert.match(
      validateInputAttributes({
        type: 'text',
        minlength: '-1',
        maxlength: null,
        min: null,
        max: null,
        step: null,
      }) ?? '',
      /non-negative integer/,
    );
    assert.match(
      validateInputAttributes({
        type: 'text',
        minlength: '10',
        maxlength: '5',
        min: null,
        max: null,
        step: null,
      }) ?? '',
      /cannot be greater than "maxlength"/,
    );
    assert.match(
      validateInputAttributes({
        type: 'number',
        minlength: null,
        maxlength: null,
        min: '20',
        max: '10',
        step: null,
      }) ?? '',
      /cannot be greater than "max"/,
    );
    assert.match(
      validateInputAttributes({
        type: 'number',
        minlength: null,
        maxlength: null,
        min: null,
        max: null,
        step: '0',
      }) ?? '',
      /"step" must be "any" or a positive number/,
    );
  });
});

describe('validateTextareaAttributes', () => {
  it('accepts valid wrap, length bounds, rows, and cols', () => {
    for (const wrap of TEXTAREA_WRAPS) {
      assert.equal(
        validateTextareaAttributes({ wrap, minlength: '0', maxlength: '200', rows: '4', cols: '40' }),
        null,
      );
    }
  });

  it('rejects invalid wrap, rows/cols, and length bounds', () => {
    assert.match(
      validateTextareaAttributes({ wrap: 'off', minlength: null, maxlength: null, rows: null, cols: null }) ?? '',
      /invalid "wrap" value "off"/,
    );
    assert.match(
      validateTextareaAttributes({ wrap: null, minlength: null, maxlength: null, rows: '0', cols: null }) ?? '',
      /"rows" must be a positive integer/,
    );
    assert.match(
      validateTextareaAttributes({ wrap: null, minlength: null, maxlength: null, rows: null, cols: '-3' }) ?? '',
      /"cols" must be a positive integer/,
    );
    assert.match(
      validateTextareaAttributes({ wrap: null, minlength: '8', maxlength: '4', rows: null, cols: null }) ?? '',
      /cannot be greater than "maxlength"/,
    );
  });
});

describe('validateSelectAttributes', () => {
  it('accepts single select and rejects multiple in v1', () => {
    assert.equal(validateSelectAttributes({ multiple: false }), null);
    assert.match(
      validateSelectAttributes({ multiple: true }) ?? '',
      /"multiple" is not supported in v1/,
    );
  });
});

describe('validateDatePickerAttributes', () => {
  it('accepts absent, empty, and valid ISO min/max bounds', () => {
    assert.equal(validateDatePickerAttributes({ min: null, max: null }), null);
    assert.equal(validateDatePickerAttributes({ min: '', max: '' }), null);
    assert.equal(validateDatePickerAttributes({ min: '2026-01-01', max: '2026-12-31' }), null);
    assert.equal(validateDatePickerAttributes({ min: '2026-06-15', max: '2026-06-15' }), null);
  });

  it('rejects invalid ISO dates and inverted ranges', () => {
    assert.match(
      validateDatePickerAttributes({ min: '01/01/2026', max: null }) ?? '',
      /invalid "min" date/,
    );
    assert.match(
      validateDatePickerAttributes({ min: null, max: '2026-02-29' }) ?? '',
      /invalid "max" date/,
    );
    assert.match(
      validateDatePickerAttributes({ min: '2026-12-31', max: '2026-01-01' }) ?? '',
      /cannot be greater than "max"/,
    );
  });
});

describe('validateSliderAttributes', () => {
  it('accepts default and valid numeric bounds/step', () => {
    assert.equal(validateSliderAttributes({ min: null, max: null, step: null }), null);
    assert.equal(validateSliderAttributes({ min: '-10', max: '10', step: '0.5' }), null);
    assert.equal(validateSliderAttributes({ min: '0', max: '1', step: 'any' }), null);
  });

  it('rejects non-finite bounds, min >= max, and non-positive step', () => {
    assert.match(
      validateSliderAttributes({ min: 'abc', max: '10', step: null }) ?? '',
      /"min" must be a finite number/,
    );
    assert.match(
      validateSliderAttributes({ min: '0', max: ' ', step: null }) ?? '',
      /"max" must be a finite number/,
    );
    assert.match(
      validateSliderAttributes({ min: '10', max: '10', step: null }) ?? '',
      /"min" \(10\) must be less than "max" \(10\)/,
    );
    assert.match(
      validateSliderAttributes({ min: '10', max: '5', step: null }) ?? '',
      /"min" \(10\) must be less than "max" \(5\)/,
    );
    assert.match(
      validateSliderAttributes({ min: '0', max: '10', step: '0' }) ?? '',
      /"step" must be "any" or a positive number/,
    );
  });
});

describe('clampSliderValue', () => {
  it('clamps below min and above max', () => {
    assert.equal(clampSliderValue(-5, 0, 100, 1), 0);
    assert.equal(clampSliderValue(150, 0, 100, 1), 100);
  });

  it('snaps to integer and decimal steps without floating-point noise', () => {
    assert.equal(clampSliderValue(23, 0, 100, 5), 25);
    assert.equal(clampSliderValue(0.36, 0, 1, 0.1), 0.4);
    assert.equal(clampSliderValue(0.33, 0, 1, 'any'), 0.33);
  });

  it('computes snapped midpoint values cleanly', () => {
    assert.equal(clampSliderValue((0 + 100) / 2, 0, 100, 1), 50);
    assert.equal(clampSliderValue((0 + 1) / 2, 0, 1, 0.2), 0.6);
  });
});
