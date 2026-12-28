import { createStyleSheet, defineElement } from '../../base/peg-element.ts';
import { PegCheckableElement } from '../../base/peg-checkable-element.ts';
import radioCss from './peg-radio.css';

const styles = createStyleSheet(radioCss);

/**
 * Form-associated radio control with cross-Shadow-DOM group coordination,
 * mutual exclusion, roving `tabindex`, arrow-key navigation, and group `required` validation.
 */
export class PegRadio extends PegCheckableElement {
  static observedAttributes = [
    'name',
    'value',
    'checked',
    'disabled',
    'required',
    'aria-label',
  ] as const;

  protected readonly inputType = 'radio';
  #keydownBound = false;
  #syncingGroup = false;
  #touchedGroup = false;
  #lastScope: Document | ShadowRoot | HTMLFormElement | null = null;
  #lastForm: HTMLFormElement | null = null;

  constructor() {
    super(styles);
    this.addEventListener('invalid', () => {
      this.#touchedGroup = true;
      this.#syncGroupValidity();
    });
  }

  override connectedCallback(): void {
    super.connectedCallback();
    const control = this.getInputControl();
    if (control && !this.#keydownBound) {
      control.addEventListener('keydown', this.#handleKeydown);
      this.#keydownBound = true;
    }
    this.#syncGroup();
  }

  disconnectedCallback(): void {
    // Recompute roving tabindex and group validity among remaining siblings.
    this.#syncGroup(this.#lastScope, this.#lastForm);
    this.#lastScope = null;
    this.#lastForm = null;
  }

  override attributeChangedCallback(
    name: string,
    oldValue: string | null,
    newValue: string | null,
  ): void {
    super.attributeChangedCallback(name, oldValue, newValue);
    if (oldValue !== newValue && this.isConnected && (name === 'name' || name === 'disabled' || name === 'required')) {
      this.#syncGroup();
    }
  }

  override formDisabledCallback(disabled: boolean): void {
    super.formDisabledCallback(disabled);
    this.#syncGroup();
  }

  protected override activateFromHostClick(): void {
    if (this.checked) {
      return;
    }
    this.markDirty();
    const control = this.getInputControl();
    if (control) {
      control.checked = true;
    }
    this.onCheckedChanged();
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    this.dispatchChange();
  }

  protected override onCheckedChanged(): void {
    this.syncFormValue();
    if (!this.#syncingGroup) {
      this.#syncGroup();
    }
  }

  protected override syncValidity(): void {
    if (!this.#syncingGroup) {
      this.#syncGroupValidity();
    }
  }

  #getGroupRadios(
    scopeOverride?: Document | ShadowRoot | HTMLFormElement | null,
    formOverride?: HTMLFormElement | null,
  ): PegRadio[] {
    if (!this.name) {
      return this.isConnected ? [this] : [];
    }
    const form = scopeOverride !== undefined ? (formOverride ?? null) : this.form;
    const rawScope = scopeOverride ?? (form ?? this.getRootNode());
    if (
      !(
        rawScope instanceof Document ||
        rawScope instanceof ShadowRoot ||
        rawScope instanceof HTMLFormElement
      )
    ) {
      return this.isConnected ? [this] : [];
    }
    if (this.isConnected) {
      this.#lastScope = rawScope;
      this.#lastForm = form;
    }
    const all = Array.from(rawScope.querySelectorAll('peg-radio')) as PegRadio[];
    return all.filter(
      (el) => el.isConnected && el.name === this.name && (form ? el.form === form : el.form === null),
    );
  }

  #setUncheckedByGroup(): void {
    this.markDirty();
    const control = this.getInputControl();
    if (control) {
      control.checked = false;
    }
    this.syncFormValue();
  }

  #syncGroup(
    scopeOverride?: Document | ShadowRoot | HTMLFormElement | null,
    formOverride?: HTMLFormElement | null,
  ): void {
    if (this.#syncingGroup) {
      return;
    }
    this.#syncingGroup = true;
    try {
      const group = this.#getGroupRadios(scopeOverride, formOverride);
      if (this.isConnected && this.checked) {
        for (const member of group) {
          if (member !== this && member.checked) {
            member.#setUncheckedByGroup();
          }
        }
      }

      const enabled = group.filter((member) => !member.isEffectivelyDisabled());
      const tabTarget = enabled.find((member) => member.checked) ?? enabled[0] ?? null;
      for (const member of group) {
        const control = member.getInputControl();
        if (control) {
          control.tabIndex = member === tabTarget ? 0 : -1;
        }
      }

      this.#syncGroupValidity(group);
    } finally {
      this.#syncingGroup = false;
    }
  }

  #syncGroupValidity(existingGroup?: PegRadio[]): void {
    const group = existingGroup ?? this.#getGroupRadios();
    const anyChecked = group.some((member) => member.checked && !member.isEffectivelyDisabled());
    const anyRequired = group.some((member) => member.required && !member.isEffectivelyDisabled());
    const groupInvalid = anyRequired && !anyChecked;
    const showInvalid = groupInvalid && group.some((member) => member.#touchedGroup);

    for (const member of group) {
      const control = member.getInputControl();
      if (!control) {
        continue;
      }
      if (member.internals) {
        if (groupInvalid && member.required && !member.isEffectivelyDisabled()) {
          member.internals.setValidity(
            { valueMissing: true },
            'Please select one of these options.',
            control,
          );
        } else {
          member.internals.setValidity({});
        }
      }
      const mark = showInvalid && !member.isEffectivelyDisabled();
      control.classList.toggle('is-invalid', mark);
      if (mark) {
        control.setAttribute('aria-invalid', 'true');
      } else {
        control.removeAttribute('aria-invalid');
      }
    }
  }

  #handleKeydown = (event: KeyboardEvent): void => {
    let delta = 0;
    if (event.key === 'ArrowDown') {
      delta = 1;
    } else if (event.key === 'ArrowUp') {
      delta = -1;
    } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      const isRtl = getComputedStyle(this).direction === 'rtl';
      delta = (event.key === 'ArrowRight') !== isRtl ? 1 : -1;
    } else {
      return;
    }

    const enabled = this.#getGroupRadios().filter((member) => !member.isEffectivelyDisabled());
    const currentIndex = enabled.indexOf(this);
    if (currentIndex === -1 || enabled.length < 2) {
      return;
    }

    event.preventDefault();
    const nextIndex = (currentIndex + delta + enabled.length) % enabled.length;
    const target = enabled[nextIndex]!;
    target.getInputControl()?.focus();
    target.activateFromHostClick();
  };
}

defineElement('peg-radio', PegRadio);

declare global {
  interface HTMLElementTagNameMap {
    'peg-radio': PegRadio;
  }
}
