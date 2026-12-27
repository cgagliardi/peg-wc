import { createStyleSheet, defineElement } from '../../base/peg-element.ts';
import type { FormControlElement } from '../../base/peg-form-element.ts';
import { PegTextFieldElement, textFieldStyles } from '../../base/peg-text-field.ts';
import {
  type TextareaWrap,
  validateTextareaAttributes,
} from '../../base/validators.ts';
import textareaCss from './peg-textarea.css';

const styles = createStyleSheet(textareaCss);

const OPTIONAL_ATTRS = [
  'placeholder',
  'rows',
  'cols',
  'minlength',
  'maxlength',
  'wrap',
  'autocomplete',
  'enterkeyhint',
] as const;

/**
 * Form-associated multi-line text input wrapping a native `<textarea>`.
 * Uses the `value` attribute when present, or initial light-DOM text content as the default value.
 */
export class PegTextarea extends PegTextFieldElement<HTMLTextAreaElement> {
  static observedAttributes = [
    'name',
    'value',
    'placeholder',
    'disabled',
    'readonly',
    'required',
    'rows',
    'cols',
    'minlength',
    'maxlength',
    'wrap',
    'autocomplete',
    'enterkeyhint',
    'aria-label',
  ] as const;

  readonly #root: ShadowRoot;
  #control: HTMLTextAreaElement | null = null;
  #dirty = false;
  #initialTextContent: string | null = null;

  constructor() {
    super();
    this.#root = this.attachShadowRoot([textFieldStyles, styles]);
  }

  /** Current textarea value. */
  get value(): string {
    return this.#control?.value ?? this.defaultValue;
  }

  set value(value: string) {
    this.#dirty = true;
    const control = this.#ensureControl();
    control.value = value;
    this.internals?.setFormValue(control.value);
    this.syncValidity();
  }

  /** Initial value from `value` attribute or initial light-DOM text, restored on form reset. */
  get defaultValue(): string {
    return this.getAttribute('value') ?? this.#initialTextContent ?? '';
  }

  set defaultValue(value: string) {
    this.setAttribute('value', value);
  }

  get placeholder(): string {
    return this.getAttribute('placeholder') ?? '';
  }

  set placeholder(value: string) {
    this.setAttribute('placeholder', value);
  }

  get readOnly(): boolean {
    return this.hasAttribute('readonly');
  }

  set readOnly(value: boolean) {
    this.reflectBooleanAttr('readonly', value);
  }

  get rows(): number {
    const raw = this.getAttribute('rows');
    return raw === null ? 2 : Number(raw);
  }

  set rows(value: number) {
    this.setAttribute('rows', String(value));
  }

  get cols(): number {
    const raw = this.getAttribute('cols');
    return raw === null ? 20 : Number(raw);
  }

  set cols(value: number) {
    this.setAttribute('cols', String(value));
  }

  get minLength(): number {
    const raw = this.getAttribute('minlength');
    return raw === null ? -1 : Number(raw);
  }

  set minLength(value: number) {
    this.reflectStringAttr('minlength', value < 0 ? null : String(value));
  }

  get maxLength(): number {
    const raw = this.getAttribute('maxlength');
    return raw === null ? -1 : Number(raw);
  }

  set maxLength(value: number) {
    this.reflectStringAttr('maxlength', value < 0 ? null : String(value));
  }

  get wrap(): TextareaWrap {
    return this.getAttribute('wrap') === 'hard' ? 'hard' : 'soft';
  }

  set wrap(value: TextareaWrap) {
    this.setAttribute('wrap', value);
  }

  get autocomplete(): string {
    return this.getAttribute('autocomplete') ?? '';
  }

  set autocomplete(value: string) {
    this.setAttribute('autocomplete', value);
  }

  override get enterKeyHint(): string {
    return this.getAttribute('enterkeyhint') ?? '';
  }

  override set enterKeyHint(value: string) {
    this.setAttribute('enterkeyhint', value);
  }

  /** Selects all text in the internal textarea. */
  select(): void {
    this.#control?.select();
  }

  /** Sets the text selection range in the internal textarea. */
  setSelectionRange(
    start: number | null,
    end: number | null,
    direction?: 'forward' | 'backward' | 'none',
  ): void {
    this.#control?.setSelectionRange(start, end, direction);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.#initialTextContent === null) {
      this.#initialTextContent = this.textContent ?? '';
    }
    const control = this.#ensureControl();
    this.#syncControl(control);
    this.internals?.setFormValue(control.value);
    this.syncValidity();
    this.syncAccessibleName(this.#root, control);
    // Re-sync after initial HTML parsing so trailing `<label for="...">` elements resolve.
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

  /** Restores the initial value on `<form>` reset. */
  formResetCallback(): void {
    this.#dirty = false;
    const control = this.#ensureControl();
    control.value = this.defaultValue;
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
    return validateTextareaAttributes({
      wrap: this.getAttribute('wrap'),
      minlength: this.getAttribute('minlength'),
      maxlength: this.getAttribute('maxlength'),
      rows: this.getAttribute('rows'),
      cols: this.getAttribute('cols'),
    });
  }

  #ensureControl(): HTMLTextAreaElement {
    if (this.#control) {
      return this.#control;
    }
    let control = this.#root.querySelector<HTMLTextAreaElement>('[part="control"]');
    if (!control) {
      control = document.createElement('textarea');
      control.id = 'control';
      control.className = 'control';
      control.setAttribute('part', 'control');
    }
    this.bindFieldControl(this.#root, control);
    control.addEventListener('input', this.#handleInput);
    control.addEventListener('change', this.#handleChange);
    control.addEventListener('blur', this.#handleBlur);
    this.#control = control;
    return control;
  }

  #syncControl(control: HTMLTextAreaElement): void {
    control.disabled = this.isEffectivelyDisabled();
    control.readOnly = this.readOnly;
    control.required = this.required;
    this.syncFieldState(this.readOnly);

    for (const attr of OPTIONAL_ATTRS) {
      this.syncOptionalAttr(control, attr, this.getAttribute(attr));
    }

    if (!this.#dirty) {
      control.value = this.defaultValue;
    }
  }

  #handleInput = (): void => {
    if (!this.#control) {
      return;
    }
    this.#dirty = true;
    this.internals?.setFormValue(this.#control.value);
    this.syncValidity();
  };

  #handleChange = (): void => {
    this.dispatchChange();
  };

  #handleBlur = (): void => {
    this.handleFieldBlur();
    if (this.#dirty) {
      this.markTouched();
      this.syncValidity();
    }
  };
}

defineElement('peg-textarea', PegTextarea);

declare global {
  interface HTMLElementTagNameMap {
    'peg-textarea': PegTextarea;
  }
}
