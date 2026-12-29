import {
  createStyleSheet,
  hasSlottedNodes,
  syncAriaReferences,
} from './peg-element.ts';
import { type FormControlElement, PegFormElement } from './peg-form-element.ts';
import checkableCss from './peg-checkable-element.css';

/** Shared constructable stylesheet for checkable primitives (`checkbox`, `radio`, `toggle`). */
export const checkableBaseStyles = createStyleSheet(checkableCss);

/**
 * Shared base class for checkable form primitives (`<peg-checkbox>`, `<peg-radio>`, `<peg-toggle>`).
 * Supports both inline slotted label text and external `<label for="...">` associations.
 */
export abstract class PegCheckableElement extends PegFormElement {
  /** Native input type rendered inside Shadow DOM. */
  protected abstract readonly inputType: 'checkbox' | 'radio';

  /** Optional ARIA role override on the inner input (e.g. `'switch'` for `<peg-toggle>`). */
  protected readonly controlRole: string | null = null;

  readonly #root: ShadowRoot;
  #control: HTMLInputElement | null = null;
  #labelSpan: HTMLSpanElement | null = null;
  #slot: HTMLSlotElement | null = null;
  #dirty = false;

  constructor(sheet: CSSStyleSheet) {
    super();
    this.#root = this.attachShadowRoot([checkableBaseStyles, sheet]);
    this.addEventListener('click', (event) => {
      // External `<label for="id">` clicks and `host.click()` target the host directly.
      if (
        event.composedPath()[0] === this &&
        !event.defaultPrevented &&
        !this.isEffectivelyDisabled()
      ) {
        this.activateFromHostClick();
      }
    });
  }

  /** Value submitted to a `<form>` when checked. Defaults to `'on'`. */
  get value(): string {
    return this.getAttribute('value') ?? 'on';
  }

  set value(value: string) {
    this.setAttribute('value', value);
  }

  /** Whether the control is currently checked. */
  get checked(): boolean {
    return this.#control?.checked ?? this.hasAttribute('checked');
  }

  set checked(value: boolean) {
    this.#dirty = true;
    const control = this.#ensureControl();
    control.checked = Boolean(value);
    this.onCheckedChanged();
  }

  /** Initial checked state reflected from the `checked` attribute, restored on form reset. */
  get defaultChecked(): boolean {
    return this.hasAttribute('checked');
  }

  set defaultChecked(value: boolean) {
    this.reflectBooleanAttr('checked', value);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    const control = this.#ensureControl();
    this.#syncControl(control);
    this.#syncSlotLabel();
    this.onCheckedChanged();
    this.initAccessibleName(this.#root, control);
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
    if (name === 'checked' && !this.#dirty) {
      control.checked = this.defaultChecked;
    }
    if (name === 'checked' || name === 'value' || name === 'required' || name === 'disabled') {
      this.onCheckedChanged();
    }
    if (name === 'aria-label' || name === 'aria-labelledby' || name === 'aria-describedby') {
      this.syncAccessibleName(this.#root, control);
    }
  }

  /** Restores the initial `checked` attribute on `<form>` reset. */
  formResetCallback(): void {
    this.#dirty = false;
    const control = this.#ensureControl();
    control.checked = this.defaultChecked;
    this.resetTouched();
    this.onCheckedChanged();
  }

  /** Restores persisted checked state from browser session/autofill state. */
  formStateRestoreCallback(state: string | File | FormData | null): void {
    this.checked = state !== null;
  }

  protected override getFormControl(): FormControlElement | null {
    return this.#control;
  }

  protected override syncAccessibleName(root: ShadowRoot, control: HTMLElement): void {
    // When inline slotted text provides the native `<label>` wrapping the input, avoid
    // setting an empty `aria-label` unless the host explicitly carries label attributes.
    if (
      hasSlottedNodes(this.#slot) &&
      !this.hasAttribute('aria-label') &&
      !this.hasAttribute('aria-labelledby')
    ) {
      syncAriaReferences(this, root, control, { includeLabels: false });
      return;
    }
    super.syncAccessibleName(root, control);
  }

  /** Returns the typed internal `<input>` element, or `null` before creation. */
  protected getInputControl(): HTMLInputElement | null {
    return this.#control;
  }

  /** Updates the form value (`value` when checked, `null` when unchecked). */
  protected syncFormValue(): void {
    this.internals?.setFormValue(this.checked ? this.value : null);
  }

  /** Hook called whenever checked state changes via user action, setter, reset, or attribute. */
  protected onCheckedChanged(): void {
    this.syncFormValue();
    this.syncValidity();
  }

  /** Hook called once after the internal `<input>` element is created or adopted from DSD. */
  protected onControlCreated(_control: HTMLInputElement): void {}

  /** Marks this control as modified by user/script interaction. */
  protected markDirty(): void {
    this.#dirty = true;
  }

  /** Handles activation triggered by clicking an external `<label for>` or calling `host.click()`. */
  protected activateFromHostClick(): void {
    const control = this.#ensureControl();
    this.#dirty = true;
    control.checked = !control.checked;
    this.onCheckedChanged();
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    this.dispatchChange();
  }

  #ensureControl(): HTMLInputElement {
    if (this.#control) {
      return this.#control;
    }

    let control = this.#root.querySelector<HTMLInputElement>('[part="control"]');
    let labelSpan = this.#root.querySelector<HTMLSpanElement>('[part="label"]');
    let slot = this.#root.querySelector<HTMLSlotElement>('slot');

    if (!control) {
      const wrapper = document.createElement('label');
      wrapper.className = 'wrapper';

      control = document.createElement('input');
      control.id = 'control';
      control.className = 'control';
      control.type = this.inputType;
      control.setAttribute('part', 'control');
      if (this.controlRole) {
        control.setAttribute('role', this.controlRole);
      }

      labelSpan = document.createElement('span');
      labelSpan.className = 'label';
      labelSpan.setAttribute('part', 'label');
      labelSpan.hidden = true;

      slot = document.createElement('slot');
      labelSpan.append(slot);
      wrapper.append(control, labelSpan);
      this.#root.replaceChildren(wrapper);
    }

    control.addEventListener('input', this.#handleInput);
    control.addEventListener('change', this.#handleChange);
    control.addEventListener('blur', this.#handleBlur);
    slot?.addEventListener('slotchange', this.#handleSlotChange);

    this.#control = control;
    this.#labelSpan = labelSpan;
    this.#slot = slot;
    this.onControlCreated(control);
    return control;
  }

  #syncControl(control: HTMLInputElement): void {
    control.type = this.inputType;
    if (this.controlRole) {
      control.setAttribute('role', this.controlRole);
    }
    control.disabled = this.isEffectivelyDisabled();
    control.required = this.required;
    control.value = this.value;
    if (!this.#dirty) {
      control.checked = this.defaultChecked;
    }
  }

  #syncSlotLabel(): void {
    if (this.#labelSpan) {
      this.#labelSpan.hidden = !hasSlottedNodes(this.#slot);
    }
  }

  #handleSlotChange = (): void => {
    this.#syncSlotLabel();
    if (this.#control) {
      this.syncAccessibleName(this.#root, this.#control);
    }
  };

  #handleInput = (): void => {
    this.#dirty = true;
    this.onCheckedChanged();
  };

  #handleChange = (): void => {
    this.markTouched();
    this.onCheckedChanged();
    this.dispatchChange();
  };

  #handleBlur = (): void => {
    if (this.#dirty) {
      this.markTouched();
      this.syncValidity();
    }
  };
}
