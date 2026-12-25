import { createStyleSheet, defineElement } from '../../base/peg-element.ts';
import { PegCheckableElement } from '../../base/peg-checkable-element.ts';
import checkboxCss from './peg-checkbox.css';

const styles = createStyleSheet(checkboxCss);

/**
 * Form-associated checkbox supporting both inline slotted label text and external
 * `<label for="...">` associations, plus the `indeterminate` JS state.
 */
export class PegCheckbox extends PegCheckableElement {
  static observedAttributes = [
    'name',
    'value',
    'checked',
    'disabled',
    'required',
    'aria-label',
  ] as const;

  protected readonly inputType = 'checkbox';
  #indeterminate = false;

  constructor() {
    super(styles);
  }

  /** Visual indeterminate state (cleared automatically on user toggle). */
  get indeterminate(): boolean {
    return this.getInputControl()?.indeterminate ?? this.#indeterminate;
  }

  set indeterminate(value: boolean) {
    this.#indeterminate = Boolean(value);
    const control = this.getInputControl();
    if (control) {
      control.indeterminate = this.#indeterminate;
    }
  }

  override connectedCallback(): void {
    super.connectedCallback();
    const control = this.getInputControl();
    if (control) {
      control.indeterminate = this.#indeterminate;
    }
  }

  override formResetCallback(): void {
    this.#indeterminate = false;
    const control = this.getInputControl();
    if (control) {
      control.indeterminate = false;
    }
    super.formResetCallback();
  }

  protected override onCheckedChanged(): void {
    if (this.#indeterminate) {
      this.#indeterminate = false;
      const control = this.getInputControl();
      if (control) {
        control.indeterminate = false;
      }
    }
    super.onCheckedChanged();
  }
}

defineElement('peg-checkbox', PegCheckbox);

declare global {
  interface HTMLElementTagNameMap {
    'peg-checkbox': PegCheckbox;
  }
}
