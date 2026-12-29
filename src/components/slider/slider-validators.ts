import { parseFiniteBound, validateRange } from '../../base/validator-helpers.ts';

/** Raw attribute snapshot used to validate `<peg-slider>`. */
export interface SliderAttributeSnapshot {
  readonly min: string | null;
  readonly max: string | null;
  readonly step: string | null;
}

/** Validates attribute combinations on `<peg-slider>`. */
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
