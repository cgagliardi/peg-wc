import type { FormControlElement } from '../../base/peg-form-element.ts';
import { PegTextFieldElement } from '../../base/peg-text-field.ts';

/**
 * Shared internal base for `<peg-input>` and `<peg-textarea>` holding common
 * text-entry properties, validation sync, form reset/restore, and event wiring.
 */
export abstract class PegTextEntryElement<
  T extends HTMLInputElement | HTMLTextAreaElement,
> extends PegTextFieldElement<T> {
  /** Attributes forwarded verbatim from the host to the internal text control. */
  protected abstract readonly optionalAttrs: readonly string[];

  protected readonly root: ShadowRoot;
  #control: T | null = null;
  #dirty = false;

  constructor(sheets: readonly CSSStyleSheet[]) {
    super();
    this.root = this.attachShadowRoot(sheets);
  }

  /** Current text control value. */
  get value(): string {
    return this.#control?.value ?? this.defaultValue;
  }

  set value(value: string) {
    this.#dirty = true;
    const control = this.ensureControl();
    control.value = value;
    this.internals?.setFormValue(control.value);
    this.syncValidity();
  }

  /** Initial value restored on `<form>` reset. */
  get defaultValue(): string {
    return this.getAttribute('value') ?? '';
  }

  set defaultValue(value: string) {
    this.setAttribute('value', value);
  }

  /** Placeholder text shown when empty. */
  get placeholder(): string {
    return this.getAttribute('placeholder') ?? '';
  }

  set placeholder(value: string) {
    this.setAttribute('placeholder', value);
  }

  /** Minimum allowed character length (`-1` when unset). */
  get minLength(): number {
    const raw = this.getAttribute('minlength');
    return raw === null ? -1 : Number(raw);
  }

  set minLength(value: number) {
    this.reflectStringAttr('minlength', value < 0 ? null : String(value));
  }

  /** Maximum allowed character length (`-1` when unset). */
  get maxLength(): number {
    const raw = this.getAttribute('maxlength');
    return raw === null ? -1 : Number(raw);
  }

  set maxLength(value: number) {
    this.reflectStringAttr('maxlength', value < 0 ? null : String(value));
  }

  /** Virtual keyboard enter key hint forwarded to the internal control. */
  override get enterKeyHint(): string {
    return this.getAttribute('enterkeyhint') ?? '';
  }

  override set enterKeyHint(value: string) {
    this.setAttribute('enterkeyhint', value);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    const control = this.ensureControl();
    this.syncControl(control);
    this.internals?.setFormValue(control.value);
    this.syncValidity();
    this.initAccessibleName(this.root, control);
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
    const control = this.ensureControl();
    this.syncControl(control);
    if (name === 'value' && !this.#dirty) {
      this.internals?.setFormValue(control.value);
    }
    this.syncValidity();
    if (name === 'aria-label' || name === 'aria-labelledby' || name === 'aria-describedby') {
      this.syncAccessibleName(this.root, control);
    }
  }

  /** Restores the initial value on `<form>` reset. */
  formResetCallback(): void {
    this.#dirty = false;
    const control = this.ensureControl();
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

  /** Returns the typed internal text control once created, or `null`. */
  protected getTextControl(): T | null {
    return this.#control;
  }

  /** Creates or adopts the internal control once and binds common listeners. */
  protected ensureControl(): T {
    if (this.#control) {
      return this.#control;
    }
    const control = this.createOrAdoptControl();
    this.bindFieldControl(this.root, control);
    control.addEventListener('input', this.#handleInput);
    control.addEventListener('change', this.#handleChange);
    control.addEventListener('blur', this.#handleBlur);
    this.#control = control;
    this.onControlReady(control);
    return control;
  }

  /** Creates or adopts the internal native control element (without binding listeners). */
  protected abstract createOrAdoptControl(): T;

  /** Hook called once after the internal control is bound to `.field`. */
  protected onControlReady(_control: T): void {}

  /** Syncs shared host attributes onto `control`. Subclasses may extend before/after. */
  protected syncControl(control: T): void {
    control.disabled = this.isEffectivelyDisabled();
    control.readOnly = this.readOnly;
    control.required = this.required;
    this.syncFieldState(this.readOnly);

    for (const attr of this.optionalAttrs) {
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
