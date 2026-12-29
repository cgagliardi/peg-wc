import {
  createEl,
  createStyleSheet,
  defineElement,
  hasSlottedNodes,
} from '../../base/peg-element.ts';
import { textFieldStyles } from '../../base/peg-text-field.ts';
import {
  INPUT_TYPES,
  type InputType,
  validateInputAttributes,
} from './input-validators.ts';
import inputCss from './peg-input.css';
import { PegTextEntryElement } from './peg-text-entry.ts';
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

/**
 * Form-associated single-line input limited to text and value entry types.
 * Supports RTL-friendly `start` and `end` slots for decorative icons or clickable buttons.
 * Use `<peg-checkbox>`, `<peg-radio>`, `<peg-slider>`, or `<peg-button>` for other types.
 */
export class PegInput extends PegTextEntryElement<HTMLInputElement> {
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
    'aria-labelledby',
    'aria-describedby',
  ] as const;

  protected readonly optionalAttrs = OPTIONAL_ATTRS;
  #startWrapper: HTMLSpanElement | null = null;
  #endWrapper: HTMLSpanElement | null = null;
  #startSlot: HTMLSlotElement | null = null;
  #endSlot: HTMLSlotElement | null = null;

  constructor() {
    super([textFieldStyles, styles]);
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

  override get inputMode(): string {
    return this.getAttribute('inputmode') ?? '';
  }

  override set inputMode(value: string) {
    this.setAttribute('inputmode', value);
  }

  get pattern(): string {
    return this.getAttribute('pattern') ?? '';
  }

  set pattern(value: string) {
    this.setAttribute('pattern', value);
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

  /** Syncs fieldset disabled state onto the input and adornment wrappers. */
  override formDisabledCallback(disabled: boolean): void {
    super.formDisabledCallback(disabled);
    this.#syncAdornmentDisabled();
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

  protected override createOrAdoptControl(): HTMLInputElement {
    return (
      this.root.querySelector<HTMLInputElement>('[part="control"]') ??
      createEl('input', { id: 'control', class: 'control', part: 'control' })
    );
  }

  protected override onControlReady(control: HTMLInputElement): void {
    const field = control.parentElement as HTMLDivElement;
    const start = this.#ensureAdornment(field, control, 'start');
    const end = this.#ensureAdornment(field, control, 'end');
    this.#startWrapper = start.wrapper;
    this.#startSlot = start.slot;
    this.#endWrapper = end.wrapper;
    this.#endSlot = end.slot;

    start.slot.addEventListener('slotchange', this.#handleSlotChange);
    end.slot.addEventListener('slotchange', this.#handleSlotChange);
    control.addEventListener('keydown', this.#handleKeydown);
    this.#syncSlots();
  }

  protected override syncControl(control: HTMLInputElement): void {
    control.type = this.type;
    super.syncControl(control);
    this.#syncAdornmentDisabled();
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
      wrapper = createEl('span', {
        class: `adornment adornment-${position}`,
        part: position,
        hidden: true,
      });
    } else {
      wrapper.classList.add('adornment', `adornment-${position}`);
      if (!wrapper.hasAttribute('part')) {
        wrapper.setAttribute('part', position);
      }
    }

    if (!slot) {
      slot = createEl('slot', { name: position });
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

  #syncSlots(): void {
    const hasStart = hasSlottedNodes(this.#startSlot);
    const hasEnd = hasSlottedNodes(this.#endSlot);
    const field = this.getTextControl()?.parentElement;
    if (this.#startWrapper) {
      this.#startWrapper.hidden = !hasStart;
    }
    if (this.#endWrapper) {
      this.#endWrapper.hidden = !hasEnd;
    }
    field?.classList.toggle('has-start', hasStart);
    field?.classList.toggle('has-end', hasEnd);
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

  #handleSlotChange = (): void => {
    this.#syncSlots();
  };

  #handleHostClick = (event: MouseEvent): void => {
    const control = this.getTextControl();
    if (
      event.defaultPrevented ||
      this.isEffectivelyDisabled() ||
      !control ||
      this.isInteractiveEvent(event)
    ) {
      return;
    }
    if (!event.composedPath().includes(control)) {
      control.focus();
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
