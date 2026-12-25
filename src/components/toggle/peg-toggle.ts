import { createStyleSheet, defineElement } from '../../base/peg-element.ts';
import { PegCheckableElement } from '../../base/peg-checkable-element.ts';
import toggleCss from './peg-toggle.css';

const styles = createStyleSheet(toggleCss);

/**
 * Form-associated binary switch (`role="switch"`) wrapping a native checkbox.
 * Uses `role="switch"` + `appearance: none` because `<input type="checkbox" switch>`
 * is not yet available across all baseline browsers.
 */
export class PegToggle extends PegCheckableElement {
  static observedAttributes = [
    'name',
    'value',
    'checked',
    'disabled',
    'required',
    'aria-label',
  ] as const;

  protected readonly inputType = 'checkbox';
  protected override readonly controlRole = 'switch';

  constructor() {
    super(styles);
  }
}

defineElement('peg-toggle', PegToggle);

declare global {
  interface HTMLElementTagNameMap {
    'peg-toggle': PegToggle;
  }
}
