import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BUTTON_TYPES,
  validateButtonAttributes,
  validateEnum,
  validateRange,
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
      validateButtonAttributes({ href: null, type: null, disabled: false }),
      null,
    );
    assert.equal(
      validateButtonAttributes({ href: null, type: 'submit', disabled: false }),
      null,
    );
    assert.equal(
      validateButtonAttributes({ href: null, type: 'reset', disabled: true }),
      null,
    );
    assert.equal(
      validateButtonAttributes({ href: null, type: 'button', disabled: true }),
      null,
    );
  });

  it('accepts valid link states (including omitted type)', () => {
    assert.equal(
      validateButtonAttributes({ href: '/home', type: null, disabled: false }),
      null,
    );
    assert.equal(
      validateButtonAttributes({ href: '/home', type: 'button', disabled: false }),
      null,
    );
  });

  it('rejects unknown type values', () => {
    const error = validateButtonAttributes({ href: null, type: 'link', disabled: false });
    assert.match(error ?? '', /invalid "type" value "link"/);
  });

  it('rejects href combined with type="submit" or type="reset"', () => {
    assert.match(
      validateButtonAttributes({ href: '/home', type: 'submit', disabled: false }) ?? '',
      /cannot combine "href" with type="submit"/,
    );
    assert.match(
      validateButtonAttributes({ href: '/home', type: 'reset', disabled: false }) ?? '',
      /cannot combine "href" with type="reset"/,
    );
  });

  it('rejects href combined with disabled', () => {
    assert.match(
      validateButtonAttributes({ href: '/home', type: null, disabled: true }) ?? '',
      /cannot combine "href" with "disabled"/,
    );
  });
});
