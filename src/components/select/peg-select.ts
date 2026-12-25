import { createStyleSheet, defineElement } from '../../base/peg-element.ts';
import { type FormControlElement, PegFormElement } from '../../base/peg-form-element.ts';
import { validateSelectAttributes } from '../../base/validators.ts';
import selectCss from './peg-select.css';

const styles = createStyleSheet(selectCss);

/**
 * Form-associated single-select control mirroring light-DOM `<option>` and `<optgroup>`
 * children into a native shadow `<select>`. `multiple` is intentionally omitted in v1.
 */
export class PegSelect extends PegFormElement {
  static observedAttributes = [
    'name',
    'value',
    'disabled',
    'required',
    'multiple',
    'autocomplete',
    'aria-label',
  ] as const;

  readonly #root: ShadowRoot;
  #control: HTMLSelectElement | null = null;
  #observer: MutationObserver | null = null;
  #dirty = false;
  #pendingValue: string | null = null;

  constructor() {
    super();
    this.#root = this.attachShadowRoot(styles);
  }

  /** Currently selected option value. */
  get value(): string {
    if (this.#control) {
      return this.#control.value;
    }
    return this.#pendingValue ?? this.getAttribute('value') ?? '';
  }

  set value(value: string) {
    this.#dirty = true;
    this.#pendingValue = value;
    const control = this.#ensureControl();
    control.value = value;
    this.internals?.setFormValue(control.value);
    this.syncValidity();
  }

  /** Index of the currently selected option, or `-1` when none is selected. */
  get selectedIndex(): number {
    return this.#control?.selectedIndex ?? -1;
  }

  set selectedIndex(index: number) {
    this.#dirty = true;
    const control = this.#ensureControl();
    control.selectedIndex = index;
    this.#pendingValue = control.value;
    this.internals?.setFormValue(control.value);
    this.syncValidity();
  }

  /** Live collection of mirrored `<option>` elements inside the native `<select>`. */
  get options(): HTMLOptionsCollection | null {
    return this.#control?.options ?? null;
  }

  get autocomplete(): string {
    return this.getAttribute('autocomplete') ?? '';
  }

  set autocomplete(value: string) {
    this.setAttribute('autocomplete', value);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    const control = this.#ensureControl();
    this.#syncAttributes(control);
    this.#mirrorOptions(control);
    this.#observeLightDom();
    this.syncAccessibleName(this.#root, control);
    // Re-sync after initial HTML parsing so trailing `<label for="...">` elements resolve.
    queueMicrotask(() => {
      if (this.isConnected && this.#control) {
        this.syncAccessibleName(this.#root, this.#control);
      }
    });
  }

  disconnectedCallback(): void {
    this.#observer?.disconnect();
    this.#observer = null;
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
    this.#syncAttributes(control);
    if (name === 'value' && !this.#dirty) {
      if (newValue !== null) {
        control.value = newValue;
      } else {
        this.#mirrorOptions(control);
      }
      this.internals?.setFormValue(control.value);
    }
    this.syncValidity();
    if (name === 'aria-label') {
      this.syncAccessibleName(this.#root, control);
    }
  }

  /** Restores the initial `value` attribute or `<option selected>` state on `<form>` reset. */
  formResetCallback(): void {
    this.#dirty = false;
    this.#pendingValue = null;
    const control = this.#ensureControl();
    this.#mirrorOptions(control);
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
    return validateSelectAttributes({
      multiple: this.hasAttribute('multiple'),
    });
  }

  #ensureControl(): HTMLSelectElement {
    if (this.#control) {
      return this.#control;
    }

    let control = this.#root.querySelector<HTMLSelectElement>('[part="control"]');
    let slot = this.#root.querySelector<HTMLSlotElement>('slot');

    if (!control) {
      const wrapper = document.createElement('div');
      wrapper.className = 'wrapper';

      control = document.createElement('select');
      control.id = 'control';
      control.className = 'control';
      control.setAttribute('part', 'control');

      const chevron = document.createElement('span');
      chevron.className = 'chevron';
      chevron.setAttribute('aria-hidden', 'true');

      wrapper.append(control, chevron);

      slot = document.createElement('slot');
      slot.hidden = true;

      this.#root.replaceChildren(wrapper, slot);
    } else if (!slot) {
      slot = document.createElement('slot');
      slot.hidden = true;
      this.#root.append(slot);
    }

    control.addEventListener('input', this.#handleInput);
    control.addEventListener('change', this.#handleChange);
    control.addEventListener('blur', this.#handleBlur);
    slot.addEventListener('slotchange', this.#handleLightDomChange);

    this.#control = control;
    return control;
  }

  #syncAttributes(control: HTMLSelectElement): void {
    control.disabled = this.isEffectivelyDisabled();
    control.required = this.required;
    this.syncOptionalAttr(control, 'autocomplete', this.getAttribute('autocomplete'));
  }

  #mirrorOptions(control: HTMLSelectElement): void {
    const clones: Node[] = [];
    for (const child of Array.from(this.children)) {
      if (child.tagName === 'OPTION' || child.tagName === 'OPTGROUP') {
        clones.push(child.cloneNode(true));
      }
    }
    control.replaceChildren(...clones);

    if (this.#dirty && this.#pendingValue !== null) {
      control.value = this.#pendingValue;
    } else {
      const attrValue = this.getAttribute('value');
      if (attrValue !== null) {
        control.value = attrValue;
      }
    }

    this.internals?.setFormValue(control.value);
    this.syncValidity();
  }

  #observeLightDom(): void {
    if (this.#observer || typeof MutationObserver === 'undefined') {
      return;
    }
    this.#observer = new MutationObserver(this.#handleLightDomChange);
    this.#observer.observe(this, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['value', 'label', 'disabled', 'selected'],
    });
  }

  #handleLightDomChange = (): void => {
    if (this.#control) {
      this.#mirrorOptions(this.#control);
    }
  };

  #handleInput = (): void => {
    if (!this.#control) {
      return;
    }
    this.#dirty = true;
    this.#pendingValue = this.#control.value;
    this.internals?.setFormValue(this.#control.value);
    this.syncValidity();
  };

  #handleChange = (): void => {
    if (!this.#control) {
      return;
    }
    this.#dirty = true;
    this.#pendingValue = this.#control.value;
    this.internals?.setFormValue(this.#control.value);
    this.markTouched();
    this.syncValidity();
    this.dispatchChange();
  };

  #handleBlur = (): void => {
    this.markTouched();
    this.syncValidity();
  };
}

defineElement('peg-select', PegSelect);

declare global {
  interface HTMLElementTagNameMap {
    'peg-select': PegSelect;
  }
}
