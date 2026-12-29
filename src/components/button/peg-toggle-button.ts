import {
  createEl,
  createStyleSheet,
  defineElement,
  hasSlottedNodes,
  syncCustomState,
} from '../../base/peg-element.ts';
import {
  type ToggleButtonVariant,
  validateToggleButtonAttributes,
} from './button-validators.ts';
import {
  buttonBaseStyles,
  PegButtonBase,
  syncIconOnlyState,
} from './peg-button-base.ts';
import toggleButtonCss from './peg-toggle-button.css';

const styles = createStyleSheet(toggleButtonCss);

function ensureIconWrap(content: HTMLSpanElement): void {
  if (content.querySelector('.icon-wrap')) {
    return;
  }
  const existingIconSlot = content.querySelector<HTMLSlotElement>('slot[name="icon"]');
  const existingPressedSlot = content.querySelector<HTMLSlotElement>('slot[name="icon-pressed"]');
  const iconWrap = createEl(
    'span',
    { class: 'icon-wrap', hidden: true },
    createEl('span', { class: 'icon-off' }, existingIconSlot ?? createEl('slot', { name: 'icon' })),
    createEl(
      'span',
      { class: 'icon-on', hidden: true },
      existingPressedSlot ?? createEl('slot', { name: 'icon-pressed' }),
    ),
  );
  content.prepend(iconWrap);
}

/**
 * Form-associated toggle button (`aria-pressed="true" | "false"`) with two
 * neutral-OFF → accent-ON variants (`'outline'` and `'ghost'`), Seated Peg Latch
 * inner shadows, and optional dual-icon vertical elevator swap (`slot="icon-pressed"`).
 */
export class PegToggleButton extends PegButtonBase {
  static observedAttributes = [
    'pressed',
    'variant',
    'disabled',
    'name',
    'value',
    'aria-label',
    'aria-labelledby',
    'aria-describedby',
  ] as const;

  readonly #root: ShadowRoot;
  #control: HTMLButtonElement | null = null;
  #iconWrap: HTMLSpanElement | null = null;
  #iconOnWrap: HTMLSpanElement | null = null;
  #iconSlot: HTMLSlotElement | null = null;
  #pressedIconSlot: HTMLSlotElement | null = null;
  #defaultSlot: HTMLSlotElement | null = null;
  #pressed = false;
  #dirty = false;

  constructor() {
    super();
    this.#root = this.attachShadowRoot([buttonBaseStyles, styles]);
    this.#pressed = this.hasAttribute('pressed');
    this.addEventListener('click', this.#handleClick);
  }

  /** Current pressed state of the toggle button. */
  get pressed(): boolean {
    return this.#pressed;
  }

  set pressed(value: boolean) {
    this.#dirty = true;
    this.#pressed = Boolean(value);
    if (this.isConnected) {
      this.#syncPressedState();
    }
  }

  /** Initial pressed state reflected from the `pressed` attribute, restored on form reset. */
  get defaultPressed(): boolean {
    return this.hasAttribute('pressed');
  }

  set defaultPressed(value: boolean) {
    this.reflectBooleanAttr('pressed', value);
  }

  /** Visual style variant. Defaults to `'outline'`. */
  get variant(): ToggleButtonVariant {
    return this.getAttribute('variant') === 'ghost' ? 'ghost' : 'outline';
  }

  set variant(value: ToggleButtonVariant) {
    this.setAttribute('variant', value);
  }

  /** Form value submitted when pressed and `name` is set. Defaults to `'on'`. */
  get value(): string {
    return this.getAttribute('value') ?? 'on';
  }

  set value(value: string) {
    this.setAttribute('value', value);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (!this.#dirty) {
      this.#pressed = this.defaultPressed;
    }
    this.#syncControl();
  }

  disconnectedCallback(): void {
    this.clearPress();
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
    if (name === 'pressed' && !this.#dirty) {
      this.#pressed = this.defaultPressed;
    }
    this.#syncControl();
  }

  /** Restores the initial `pressed` attribute on `<form>` reset. */
  formResetCallback(): void {
    this.#dirty = false;
    this.#pressed = this.defaultPressed;
    this.#syncPressedState();
  }

  /** Restores persisted pressed state from browser session/autofill state. */
  formStateRestoreCallback(state: string | File | FormData | null): void {
    this.pressed = state !== null;
  }

  protected override getPressControl(): HTMLElement | null {
    return this.#control;
  }

  protected override onFormDisabledChanged(): void {
    if (this.#control) {
      this.#control.disabled = this.isEffectivelyDisabled();
    }
  }

  protected override validateAttributes(): string | null {
    return validateToggleButtonAttributes({
      variant: this.getAttribute('variant'),
    });
  }

  #bindSlots(control: HTMLButtonElement): void {
    const iconSlot = control.querySelector<HTMLSlotElement>('slot[name="icon"]');
    const pressedIconSlot = control.querySelector<HTMLSlotElement>('slot[name="icon-pressed"]');
    const defaultSlot = control.querySelector<HTMLSlotElement>('slot:not([name])');

    if (this.#iconSlot !== iconSlot) {
      this.#iconSlot?.removeEventListener('slotchange', this.#handleSlotChange);
      this.#iconSlot = iconSlot;
      this.#iconSlot?.addEventListener('slotchange', this.#handleSlotChange);
    }

    if (this.#pressedIconSlot !== pressedIconSlot) {
      this.#pressedIconSlot?.removeEventListener('slotchange', this.#handleSlotChange);
      this.#pressedIconSlot = pressedIconSlot;
      this.#pressedIconSlot?.addEventListener('slotchange', this.#handleSlotChange);
    }

    if (this.#defaultSlot !== defaultSlot) {
      this.#defaultSlot?.removeEventListener('slotchange', this.#handleSlotChange);
      this.#defaultSlot = defaultSlot;
      this.#defaultSlot?.addEventListener('slotchange', this.#handleSlotChange);
    }

    this.#iconWrap = control.querySelector<HTMLSpanElement>('.icon-wrap');
    this.#iconOnWrap = control.querySelector<HTMLSpanElement>('.icon-on');
  }

  #ensureControl(): HTMLButtonElement {
    const existing =
      this.#control ?? this.#root.querySelector<HTMLButtonElement>('[part="control"]');

    if (existing) {
      existing.type = 'button';
      existing.id = existing.id || 'control';
      const content = this.ensureBaseLayers(existing);
      ensureIconWrap(content);
      this.#control = existing;
      this.#bindSlots(existing);
      return existing;
    }

    const control = createEl(
      'button',
      { id: 'control', class: 'control', part: 'control', type: 'button' },
      createEl('span', { class: 'surface', 'aria-hidden': 'true' }),
      createEl(
        'span',
        { class: 'content' },
        createEl(
          'span',
          { class: 'icon-wrap', hidden: true },
          createEl('span', { class: 'icon-off' }, createEl('slot', { name: 'icon' })),
          createEl(
            'span',
            { class: 'icon-on', hidden: true },
            createEl('slot', { name: 'icon-pressed' }),
          ),
        ),
        createEl('slot'),
      ),
    );

    this.#root.replaceChildren(control);
    this.#control = control;
    this.#bindSlots(control);
    return control;
  }

  #syncSlots(): void {
    if (!this.#control) {
      return;
    }
    const hasIcon = (this.#iconSlot?.assignedElements({ flatten: true }).length ?? 0) > 0;
    const hasPressedIcon =
      (this.#pressedIconSlot?.assignedElements({ flatten: true }).length ?? 0) > 0;
    const hasAnyIcon = hasIcon || hasPressedIcon;
    const hasLabel = hasSlottedNodes(this.#defaultSlot);

    if (this.#iconWrap) {
      this.#iconWrap.hidden = !hasAnyIcon;
    }
    if (this.#iconOnWrap) {
      this.#iconOnWrap.hidden = !hasPressedIcon;
    }
    this.#control.classList.toggle('has-pressed-icon', hasPressedIcon);
    syncIconOnlyState(this.#control, this.internals, hasAnyIcon && !hasLabel);
  }

  #syncPressedState(): void {
    if (this.#control) {
      this.#control.setAttribute('aria-pressed', String(this.#pressed));
    }
    syncCustomState(this.internals, 'pressed', this.#pressed);
    this.internals?.setFormValue(this.#pressed ? this.value : null);
  }

  #syncControl(): void {
    const control = this.#ensureControl();
    control.disabled = this.isEffectivelyDisabled();

    this.syncButtonAria(this.#root, control);
    this.#syncSlots();
    this.#syncPressedState();
    if (this.isEffectivelyDisabled()) {
      this.clearPress();
    }
  }

  #handleSlotChange = (): void => {
    this.#syncSlots();
  };

  #handleClick = (event: MouseEvent): void => {
    if (this.isEffectivelyDisabled()) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (event.defaultPrevented) {
      return;
    }
    this.#dirty = true;
    this.#pressed = !this.#pressed;
    this.#syncPressedState();
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  };
}

defineElement('peg-toggle-button', PegToggleButton);

declare global {
  interface HTMLElementTagNameMap {
    'peg-toggle-button': PegToggleButton;
  }
}
