import { createStyleSheet, defineElement } from '../../base/peg-element.ts';
import { type FormControlElement, PegFormElement } from '../../base/peg-form-element.ts';
import { clampSliderValue, validateSliderAttributes } from '../../base/validators.ts';
import sliderCss from './peg-slider.css';

const styles = createStyleSheet(sliderCss);

/**
 * Form-associated range slider wrapping a native `<input type="range">` with
 * `appearance: none` styling, pure validation (`min < max`), and step clamping.
 */
export class PegSlider extends PegFormElement {
  static observedAttributes = [
    'name',
    'value',
    'min',
    'max',
    'step',
    'disabled',
    'aria-label',
  ] as const;

  readonly #root: ShadowRoot;
  #wrapper: HTMLDivElement | null = null;
  #control: HTMLInputElement | null = null;
  #dirty = false;

  constructor() {
    super();
    this.#root = this.attachShadowRoot(styles);
  }

  /** Minimum slider bound. Defaults to `'0'`. */
  get min(): string {
    return this.getAttribute('min') ?? '0';
  }

  set min(value: string) {
    this.setAttribute('min', value);
  }

  /** Maximum slider bound. Defaults to `'100'`. */
  get max(): string {
    return this.getAttribute('max') ?? '100';
  }

  set max(value: string) {
    this.setAttribute('max', value);
  }

  /** Step increment or `'any'`. Defaults to `'1'`. */
  get step(): string {
    return this.getAttribute('step') ?? '1';
  }

  set step(value: string) {
    this.setAttribute('step', value);
  }

  /** Current slider value as a string. */
  get value(): string {
    return this.#control?.value ?? this.defaultValue;
  }

  set value(value: string) {
    this.#dirty = true;
    const control = this.#ensureControl();
    const num = Number(value);
    const next = Number.isFinite(num)
      ? String(clampSliderValue(num, this.#minNum(), this.#maxNum(), this.#stepVal()))
      : this.defaultValue;
    control.value = next;
    this.#syncFill(control);
    this.internals?.setFormValue(control.value);
    this.syncValidity();
  }

  /** Numeric value of the slider. */
  get valueAsNumber(): number {
    return Number(this.value);
  }

  set valueAsNumber(value: number) {
    this.value = String(value);
  }

  /** Initial value from `value` attribute, or the snapped midpoint matching native HTML. */
  get defaultValue(): string {
    const min = this.#minNum();
    const max = this.#maxNum();
    const step = this.#stepVal();
    const raw = this.getAttribute('value');
    if (raw !== null && raw.trim() !== '') {
      const parsed = Number(raw);
      if (Number.isFinite(parsed)) {
        return String(clampSliderValue(parsed, min, max, step));
      }
    }
    return String(clampSliderValue((min + max) / 2, min, max, step));
  }

  set defaultValue(value: string) {
    this.setAttribute('value', value);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    const control = this.#ensureControl();
    this.#syncControl(control);
    this.internals?.setFormValue(control.value);
    this.syncValidity();
    this.syncAccessibleName(this.#root, control);
    queueMicrotask(() => {
      if (this.isConnected && this.#control) {
        this.syncAccessibleName(this.#root, this.#control);
      }
    });
  }

  override attributeChangedCallback(
    name: string,
    oldValue: string | null,
    newValue: string | null,
  ): void {
    super.attributeChangedCallback(name, oldValue, newValue);
    if (oldValue === newValue || !this.isConnected) {
      return;
    }
    const control = this.#ensureControl();
    this.#syncControl(control);
    if (name === 'value' && !this.#dirty) {
      this.internals?.setFormValue(control.value);
    }
    this.syncValidity();
    if (name === 'aria-label') {
      this.syncAccessibleName(this.#root, control);
    }
  }

  /** Restores the initial `value` (or midpoint) on `<form>` reset. */
  formResetCallback(): void {
    this.#dirty = false;
    const control = this.#ensureControl();
    control.value = this.defaultValue;
    this.#syncFill(control);
    this.internals?.setFormValue(control.value);
    this.resetTouched();
    this.syncValidity();
  }

  /** Restores persisted value from browser session/autofill state. */
  formStateRestoreCallback(state: string | File | FormData | null): void {
    if (typeof state === 'string') {
      this.value = state;
    }
  }

  protected override getFormControl(): FormControlElement | null {
    return this.#control;
  }

  protected override validateAttributes(): string | null {
    return validateSliderAttributes({
      min: this.getAttribute('min'),
      max: this.getAttribute('max'),
      step: this.getAttribute('step'),
    });
  }

  #minNum(): number {
    const val = Number(this.min);
    return Number.isFinite(val) ? val : 0;
  }

  #maxNum(): number {
    const val = Number(this.max);
    return Number.isFinite(val) ? val : 100;
  }

  #stepVal(): number | 'any' {
    if (this.step === 'any') {
      return 'any';
    }
    const val = Number(this.step);
    return Number.isFinite(val) && val > 0 ? val : 1;
  }

  #ensureControl(): HTMLInputElement {
    if (this.#control) {
      return this.#control;
    }
    let control = this.#root.querySelector<HTMLInputElement>('[part="control"]');
    let wrapper =
      control?.parentElement instanceof HTMLDivElement &&
      control.parentElement.classList.contains('wrapper')
        ? control.parentElement
        : this.#root.querySelector<HTMLDivElement>('.wrapper');

    if (!control) {
      control = document.createElement('input');
      control.id = 'control';
      control.className = 'control';
      control.type = 'range';
      control.setAttribute('part', 'control');
    }

    if (!wrapper) {
      wrapper = document.createElement('div');
      wrapper.className = 'wrapper';
      if (control.isConnected && control.parentNode === this.#root) {
        control.replaceWith(wrapper);
      } else {
        this.#root.replaceChildren(wrapper);
      }
      wrapper.append(control);
    } else if (control.parentElement !== wrapper) {
      wrapper.append(control);
    }

    let track = wrapper.querySelector<HTMLSpanElement>('.track');
    if (!track) {
      track = document.createElement('span');
      track.className = 'track';
      track.setAttribute('aria-hidden', 'true');
      const fill = document.createElement('span');
      fill.className = 'fill';
      track.append(fill);
      wrapper.append(track);
    } else if (!track.querySelector('.fill')) {
      const fill = document.createElement('span');
      fill.className = 'fill';
      track.append(fill);
    }

    control.addEventListener('input', this.#handleInput);
    control.addEventListener('change', this.#handleChange);
    this.#wrapper = wrapper;
    this.#control = control;
    return control;
  }

  #syncControl(control: HTMLInputElement): void {
    control.type = 'range';
    control.min = this.min;
    control.max = this.max;
    control.step = this.step;
    control.disabled = this.isEffectivelyDisabled();
    if (!this.#dirty) {
      control.value = this.defaultValue;
    }
    this.#syncFill(control);
  }

  #syncFill(control: HTMLInputElement): void {
    const min = this.#minNum();
    const max = this.#maxNum();
    const current = Number(control.value);
    const pct = max > min && Number.isFinite(current) ? ((current - min) / (max - min)) * 100 : 0;
    const target = this.#wrapper ?? control;
    target.style.setProperty('--_pct', `${Math.min(100, Math.max(0, pct))}%`);
  }

  #handleInput = (): void => {
    if (!this.#control) {
      return;
    }
    this.#dirty = true;
    this.#syncFill(this.#control);
    this.internals?.setFormValue(this.#control.value);
    this.syncValidity();
  };

  #handleChange = (): void => {
    this.dispatchChange();
  };
}

defineElement('peg-slider', PegSlider);

declare global {
  interface HTMLElementTagNameMap {
    'peg-slider': PegSlider;
  }
}
