import { createStyleSheet, defineElement, PegElement } from '../../base/peg-element.ts';
import {
  type ButtonType,
  type ButtonVariant,
  validateButtonAttributes,
} from '../../base/validators.ts';
import buttonCss from './peg-button.css';

const styles = createStyleSheet(buttonCss);

/**
 * Native-feeling button primitive that renders a `<button>` by default or an
 * `<a>` when `href` is set. Defaults to `type="submit"` like HTML `<button>`,
 * acting as a harmless no-op when placed outside a `<form>`.
 */
export class PegButton extends PegElement {
  static formAssociated = true;

  static observedAttributes = [
    'type',
    'variant',
    'disabled',
    'href',
    'target',
    'rel',
    'name',
    'value',
    'aria-label',
  ] as const;

  readonly #root: ShadowRoot;
  #control: HTMLButtonElement | HTMLAnchorElement | null = null;
  #iconSlot: HTMLSlotElement | null = null;
  #defaultSlot: HTMLSlotElement | null = null;
  #fieldsetDisabled = false;

  constructor() {
    super();
    this.#root = this.attachShadowRoot(styles);
    this.addEventListener('click', this.#handleClick);
  }

  /** Button behavior when not a link. Defaults to `'submit'` to match native HTML. */
  get type(): ButtonType {
    const raw = this.getAttribute('type');
    if (raw === 'button' || raw === 'reset') {
      return raw;
    }
    return 'submit';
  }

  set type(value: ButtonType) {
    this.setAttribute('type', value);
  }

  /** Visual style variant. Defaults to `'primary'`. */
  get variant(): ButtonVariant {
    const raw = this.getAttribute('variant');
    if (raw === 'secondary' || raw === 'outline' || raw === 'ghost') {
      return raw;
    }
    return 'primary';
  }

  set variant(value: ButtonVariant) {
    this.setAttribute('variant', value);
  }

  /** Whether the button is disabled via its own `disabled` attribute. */
  get disabled(): boolean {
    return this.hasAttribute('disabled');
  }

  set disabled(value: boolean) {
    this.reflectBooleanAttr('disabled', value);
  }

  /** Destination URL. When set, renders an internal `<a>` instead of `<button>`. */
  get href(): string | null {
    return this.getAttribute('href');
  }

  set href(value: string | null) {
    this.reflectStringAttr('href', value);
  }

  /** Link browsing context forwarded to `<a>` when `href` is set. */
  get target(): string | null {
    return this.getAttribute('target');
  }

  set target(value: string | null) {
    this.reflectStringAttr('target', value);
  }

  /** Link relationship forwarded to `<a>` when `href` is set. */
  get rel(): string | null {
    return this.getAttribute('rel');
  }

  set rel(value: string | null) {
    this.reflectStringAttr('rel', value);
  }

  /** Optional form control name submitted alongside `value` on submit. */
  get name(): string | null {
    return this.getAttribute('name');
  }

  set name(value: string | null) {
    this.reflectStringAttr('name', value);
  }

  /** Optional form value submitted when `name` is set. */
  get value(): string {
    return this.getAttribute('value') ?? '';
  }

  set value(value: string) {
    this.setAttribute('value', value);
  }

  /** Associated ancestor `<form>`, if any and `ElementInternals` is available. */
  get form(): HTMLFormElement | null {
    return this.internals?.form ?? null;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#syncControl();
  }

  override attributeChangedCallback(
    name: string,
    oldValue: string | null,
    newValue: string | null,
  ): void {
    super.attributeChangedCallback(name, oldValue, newValue);
    if (oldValue !== newValue && this.isConnected) {
      this.#syncControl();
    }
  }

  /** Tracks `<fieldset disabled>` without mutating the host `disabled` attribute. */
  formDisabledCallback(disabled: boolean): void {
    this.#fieldsetDisabled = disabled;
    if (this.#control instanceof HTMLButtonElement) {
      this.#control.disabled = this.#isEffectivelyDisabled();
    }
  }

  protected override validateAttributes(): string | null {
    return validateButtonAttributes({
      href: this.getAttribute('href'),
      type: this.getAttribute('type'),
      variant: this.getAttribute('variant'),
      disabled: this.hasAttribute('disabled'),
    });
  }

  #isEffectivelyDisabled(): boolean {
    return this.disabled || this.#fieldsetDisabled;
  }

  #bindSlots(control: HTMLButtonElement | HTMLAnchorElement): void {
    const iconSlot = control.querySelector<HTMLSlotElement>('slot[name="icon"]');
    const defaultSlot = control.querySelector<HTMLSlotElement>('slot:not([name])');

    if (this.#iconSlot !== iconSlot) {
      this.#iconSlot?.removeEventListener('slotchange', this.#handleSlotChange);
      this.#iconSlot = iconSlot;
      this.#iconSlot?.addEventListener('slotchange', this.#handleSlotChange);
    }

    if (this.#defaultSlot !== defaultSlot) {
      this.#defaultSlot?.removeEventListener('slotchange', this.#handleSlotChange);
      this.#defaultSlot = defaultSlot;
      this.#defaultSlot?.addEventListener('slotchange', this.#handleSlotChange);
    }
  }

  #ensureControl(isLink: boolean): HTMLButtonElement | HTMLAnchorElement {
    const expectedTag = isLink ? 'A' : 'BUTTON';
    const existing = this.#control ?? this.#root.querySelector<HTMLButtonElement | HTMLAnchorElement>('[part="control"]');

    if (existing && existing.tagName === expectedTag) {
      this.#control = existing;
      this.#bindSlots(existing);
      return existing;
    }

    const control = document.createElement(isLink ? 'a' : 'button');
    control.className = 'control';
    control.setAttribute('part', 'control');
    if (control instanceof HTMLButtonElement) {
      // Prevent native shadow-root submission; #handleClick submits the outer form.
      control.type = 'button';
    }
    const iconSlot = document.createElement('slot');
    iconSlot.name = 'icon';
    control.append(iconSlot, document.createElement('slot'));

    if (existing) {
      existing.replaceWith(control);
    } else {
      this.#root.replaceChildren(control);
    }
    this.#control = control;
    this.#bindSlots(control);
    return control;
  }

  #syncIconOnly(): void {
    if (!this.#control) {
      return;
    }
    const hasIcon = (this.#iconSlot?.assignedElements({ flatten: true }).length ?? 0) > 0;
    const hasLabel = (this.#defaultSlot?.assignedNodes({ flatten: true }) ?? []).some(
      (node) =>
        node.nodeType === Node.ELEMENT_NODE ||
        (node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim().length > 0),
    );
    const iconOnly = hasIcon && !hasLabel;
    this.#control.classList.toggle('icon-only', iconOnly);

    if (this.internals && 'states' in this.internals && this.internals.states) {
      if (iconOnly) {
        this.internals.states.add('icon-only');
      } else {
        this.internals.states.delete('icon-only');
      }
    }
  }

  #syncControl(): void {
    const href = this.getAttribute('href');
    const isLink = href !== null;
    const control = this.#ensureControl(isLink);

    if (control instanceof HTMLAnchorElement && href !== null) {
      control.href = href;
      const target = this.getAttribute('target');
      if (target !== null) {
        control.target = target;
      } else {
        control.removeAttribute('target');
      }
      const rel = this.getAttribute('rel') ?? (target === '_blank' ? 'noopener noreferrer' : null);
      if (rel !== null) {
        control.rel = rel;
      } else {
        control.removeAttribute('rel');
      }
    } else if (control instanceof HTMLButtonElement) {
      control.type = 'button';
      control.disabled = this.#isEffectivelyDisabled();
    }

    const ariaLabel = this.getAttribute('aria-label');
    if (ariaLabel !== null) {
      control.setAttribute('aria-label', ariaLabel);
    } else {
      control.removeAttribute('aria-label');
    }

    this.#syncIconOnly();
  }

  #handleSlotChange = (): void => {
    this.#syncIconOnly();
  };

  #handleClick = (event: MouseEvent): void => {
    if (this.#isEffectivelyDisabled()) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (event.defaultPrevented || this.hasAttribute('href')) {
      return;
    }

    const form = this.internals?.form;
    if (!form) {
      return;
    }

    const type = this.type;
    if (type === 'submit') {
      const hasName = this.hasAttribute('name');
      if (hasName && this.internals) {
        this.internals.setFormValue(this.value);
      }
      try {
        // Never pass `this` to requestSubmit(): custom elements are not valid submitters.
        form.requestSubmit();
      } finally {
        if (hasName && this.internals) {
          this.internals.setFormValue(null);
        }
      }
    } else if (type === 'reset') {
      form.reset();
    }
  };
}

defineElement('peg-button', PegButton);

declare global {
  interface HTMLElementTagNameMap {
    'peg-button': PegButton;
  }
}
