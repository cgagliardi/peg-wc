import { createStyleSheet, defineElement } from '../../base/peg-element.ts';
import type { FormControlElement } from '../../base/peg-form-element.ts';
import { PegTextFieldElement, textFieldStyles } from '../../base/peg-text-field.ts';
import {
  INPUT_TYPES,
  type InputType,
  validateInputAttributes,
} from '../../base/validators.ts';
import inputCss from './peg-input.css';
import './peg-textarea.ts';

export { PegTextarea } from './peg-textarea.ts';

const styles = createStyleSheet(inputCss);

const OPTIONAL_ATTRS = [
  'placeholder',
  'autocomplete',
  'inputmode',
  'enterkeyhint',
  'pattern',
  'minlength',
  'maxlength',
  'min',
  'max',
  'step',
] as const;

function hasSlottedContent(slot: HTMLSlotElement | null): boolean {
  return (slot?.assignedNodes({ flatten: true }) ?? []).some(
    (node) =>
      node.nodeType === Node.ELEMENT_NODE ||
      (node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim().length > 0),
  );
}

/**
 * Form-associated single-line input limited to text and value entry types.
 * Supports RTL-friendly `start` and `end` slots for decorative icons or clickable buttons.
 * Use `<peg-checkbox>`, `<peg-radio>`, `<peg-slider>`, or `<peg-button>` for other types.
 */
export class PegInput extends PegTextFieldElement<HTMLInputElement> {
  static observedAttributes = [
    'type',
    'name',
    'value',
    'placeholder',
    'disabled',
    'readonly',
    'required',
    'autocomplete',
    'inputmode',
    'enterkeyhint',
    'pattern',
    'minlength',
    'maxlength',
    'min',
    'max',
    'step',
    'aria-label',
  ] as const;

  readonly #root: ShadowRoot;
  #field: HTMLDivElement | null = null;
  #control: HTMLInputElement | null = null;
  #startWrapper: HTMLSpanElement | null = null;
  #endWrapper: HTMLSpanElement | null = null;
  #startSlot: HTMLSlotElement | null = null;
  #endSlot: HTMLSlotElement | null = null;
  #dirty = false;

  constructor() {
    super();
    this.#root = this.attachShadowRoot([textFieldStyles, styles]);
    this.addEventListener('click', this.#handleHostClick);
  }

  /** Input type. Defaults to `'text'`. */
  get type(): InputType {
    const raw = this.getAttribute('type');
    if (raw !== null && INPUT_TYPES.includes(raw as InputType)) {
      return raw as InputType;
    }
    return 'text';
  }

  set type(value: InputType) {
    this.setAttribute('type', value);
  }

  /** Current input value. */
  get value(): string {
    return this.#control?.value ?? this.getAttribute('value') ?? '';
  }

  set value(value: string) {
    this.#dirty = true;
    const control = this.#ensureControl();
    control.value = value;
    this.internals?.setFormValue(control.value);
    this.syncValidity();
  }

  /** Initial value reflected from the `value` attribute, restored on form reset. */
  get defaultValue(): string {
    return this.getAttribute('value') ?? '';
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

  get autocomplete(): string {
    return this.getAttribute('autocomplete') ?? '';
  }

  set autocomplete(value: string) {
    this.setAttribute('autocomplete', value);
  }

  override get inputMode(): string {
    return this.getAttribute('inputmode') ?? '';
  }

  override set inputMode(value: string) {
    this.setAttribute('inputmode', value);
  }

  override get enterKeyHint(): string {
    return this.getAttribute('enterkeyhint') ?? '';
  }

  override set enterKeyHint(value: string) {
    this.setAttribute('enterkeyhint', value);
  }

  get pattern(): string {
    return this.getAttribute('pattern') ?? '';
  }

  set pattern(value: string) {
    this.setAttribute('pattern', value);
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

  get min(): string {
    return this.getAttribute('min') ?? '';
  }

  set min(value: string) {
    this.setAttribute('min', value);
  }

  get max(): string {
    return this.getAttribute('max') ?? '';
  }

  set max(value: string) {
    this.setAttribute('max', value);
  }

  get step(): string {
    return this.getAttribute('step') ?? '';
  }

  set step(value: string) {
    this.setAttribute('step', value);
  }

  /** Selects all text in the internal input. */
  select(): void {
    this.#control?.select();
  }

  /** Sets the text selection range in the internal input. */
  setSelectionRange(
    start: number | null,
    end: number | null,
    direction?: 'forward' | 'backward' | 'none',
  ): void {
    this.#control?.setSelectionRange(start, end, direction);
  }

  override connectedCallback(): void {
    super.connectedCallback();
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

  /** Restores the initial `value` attribute on `<form>` reset. */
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

  /** Syncs fieldset disabled state onto the input and adornment wrappers. */
  override formDisabledCallback(disabled: boolean): void {
    super.formDisabledCallback(disabled);
    this.#syncAdornmentDisabled();
  }

  protected override getFormControl(): FormControlElement | null {
    return this.#control;
  }

  protected override validateAttributes(): string | null {
    return validateInputAttributes({
      type: this.getAttribute('type'),
      minlength: this.getAttribute('minlength'),
      maxlength: this.getAttribute('maxlength'),
      min: this.getAttribute('min'),
      max: this.getAttribute('max'),
      step: this.getAttribute('step'),
    });
  }

  #ensureAdornment(
    field: HTMLDivElement,
    control: HTMLInputElement,
    position: 'start' | 'end',
  ): { wrapper: HTMLSpanElement; slot: HTMLSlotElement } {
    let slot = field.querySelector<HTMLSlotElement>(`slot[name="${position}"]`);
    let wrapper =
      slot?.parentElement instanceof HTMLSpanElement &&
      slot.parentElement.classList.contains('adornment')
        ? slot.parentElement
        : field.querySelector<HTMLSpanElement>(`.adornment-${position}`);

    if (!wrapper) {
      wrapper = document.createElement('span');
      wrapper.className = `adornment adornment-${position}`;
      wrapper.setAttribute('part', position);
      wrapper.hidden = true;
    } else {
      wrapper.classList.add('adornment', `adornment-${position}`);
      if (!wrapper.hasAttribute('part')) {
        wrapper.setAttribute('part', position);
      }
    }

    if (!slot) {
      slot = document.createElement('slot');
      slot.name = position;
    }
    if (slot.parentElement !== wrapper) {
      wrapper.append(slot);
    }

    if (position === 'start') {
      if (wrapper.nextElementSibling !== control) {
        control.before(wrapper);
      }
    } else if (control.nextElementSibling !== wrapper) {
      control.after(wrapper);
    }

    return { wrapper, slot };
  }

  #ensureControl(): HTMLInputElement {
    if (this.#control) {
      return this.#control;
    }
    let control = this.#root.querySelector<HTMLInputElement>('[part="control"]');
    if (!control) {
      control = document.createElement('input');
      control.id = 'control';
      control.className = 'control';
      control.setAttribute('part', 'control');
    }
    const field = this.bindFieldControl(this.#root, control);
    this.#field = field;

    const start = this.#ensureAdornment(field, control, 'start');
    const end = this.#ensureAdornment(field, control, 'end');
    this.#startWrapper = start.wrapper;
    this.#startSlot = start.slot;
    this.#endWrapper = end.wrapper;
    this.#endSlot = end.slot;

    start.slot.addEventListener('slotchange', this.#handleSlotChange);
    end.slot.addEventListener('slotchange', this.#handleSlotChange);

    control.addEventListener('input', this.#handleInput);
    control.addEventListener('change', this.#handleChange);
    control.addEventListener('blur', this.#handleBlur);
    control.addEventListener('keydown', this.#handleKeydown);
    this.#control = control;
    this.#syncSlots();
    return control;
  }

  #syncSlots(): void {
    const hasStart = hasSlottedContent(this.#startSlot);
    const hasEnd = hasSlottedContent(this.#endSlot);
    if (this.#startWrapper) {
      this.#startWrapper.hidden = !hasStart;
    }
    if (this.#endWrapper) {
      this.#endWrapper.hidden = !hasEnd;
    }
    this.#field?.classList.toggle('has-start', hasStart);
    this.#field?.classList.toggle('has-end', hasEnd);
    this.#syncAdornmentDisabled();
  }

  #syncAdornmentDisabled(): void {
    const disabled = this.isEffectivelyDisabled();
    if (this.#startWrapper) {
      this.#startWrapper.inert = disabled;
    }
    if (this.#endWrapper) {
      this.#endWrapper.inert = disabled;
    }
  }

  #syncControl(control: HTMLInputElement): void {
    control.type = this.type;
    control.disabled = this.isEffectivelyDisabled();
    control.readOnly = this.readOnly;
    control.required = this.required;
    this.syncFieldState(this.readOnly);
    this.#syncAdornmentDisabled();

    for (const attr of OPTIONAL_ATTRS) {
      this.syncOptionalAttr(control, attr, this.getAttribute(attr));
    }

    if (!this.#dirty) {
      control.value = this.defaultValue;
    }
  }

  #handleSlotChange = (): void => {
    this.#syncSlots();
  };

  #handleHostClick = (event: MouseEvent): void => {
    if (
      event.defaultPrevented ||
      this.isEffectivelyDisabled() ||
      !this.#control ||
      this.isInteractiveEvent(event)
    ) {
      return;
    }
    if (!event.composedPath().includes(this.#control)) {
      this.#control.focus();
    }
  };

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

  #handleKeydown = (event: KeyboardEvent): void => {
    if (event.key === 'Enter' && !event.isComposing && !event.defaultPrevented) {
      this.internals?.form?.requestSubmit();
    }
  };
}

defineElement('peg-input', PegInput);

declare global {
  interface HTMLElementTagNameMap {
    'peg-input': PegInput;
  }
}
