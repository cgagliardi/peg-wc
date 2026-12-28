import { PegElement } from './peg-element.ts';

/** Native form control elements wrapped inside `<peg-*>` shadow roots. */
export type FormControlElement = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

type ShadowRootWithRefTarget = ShadowRoot & { referenceTarget: string | null };

const VALIDITY_KEYS: readonly (keyof ValidityStateFlags)[] = [
  'valueMissing',
  'typeMismatch',
  'patternMismatch',
  'tooLong',
  'tooShort',
  'rangeUnderflow',
  'rangeOverflow',
  'stepMismatch',
  'badInput',
  'customError',
];

function copyValidityFlags(state: ValidityState): ValidityStateFlags {
  const flags: ValidityStateFlags = {};
  for (const key of VALIDITY_KEYS) {
    if (state[key]) {
      flags[key] = true;
    }
  }
  return flags;
}

/**
 * Shared base class for form-associated `<peg-*>` controls.
 * Mirrors native constraint validation into `ElementInternals`, tracks
 * `<fieldset disabled>` without mutating the host attribute, bridges external
 * `<label for="...">` references across Shadow DOM, and re-dispatches `change`.
 */
export abstract class PegFormElement extends PegElement {
  static formAssociated = true;

  #fieldsetDisabled = false;
  #customValidityMessage = '';
  #touched = false;

  constructor() {
    super();
    this.addEventListener('invalid', () => {
      this.markTouched();
      this.syncValidity();
    });
  }

  /** Form field name used during submission. */
  get name(): string {
    return this.getAttribute('name') ?? '';
  }

  set name(value: string) {
    this.setAttribute('name', value);
  }

  /** Whether the control is disabled via its own `disabled` attribute. */
  get disabled(): boolean {
    return this.hasAttribute('disabled');
  }

  set disabled(value: boolean) {
    this.reflectBooleanAttr('disabled', value);
  }

  /** Whether a value is required for constraint validation. */
  get required(): boolean {
    return this.hasAttribute('required');
  }

  set required(value: boolean) {
    this.reflectBooleanAttr('required', value);
  }

  /** Associated ancestor `<form>`, if any and `ElementInternals` is available. */
  get form(): HTMLFormElement | null {
    return this.internals?.form ?? null;
  }

  /** Current constraint validation state. */
  get validity(): ValidityState | null {
    return this.internals?.validity ?? this.getFormControl()?.validity ?? null;
  }

  /** Localized validation message when invalid, or an empty string when valid. */
  get validationMessage(): string {
    return this.internals?.validationMessage ?? this.getFormControl()?.validationMessage ?? '';
  }

  /** Whether the control participates in constraint validation. */
  get willValidate(): boolean {
    return this.internals?.willValidate ?? this.getFormControl()?.willValidate ?? false;
  }

  /** Checks validity without showing the browser validation popup. */
  checkValidity(): boolean {
    this.syncValidity();
    return this.internals?.checkValidity() ?? this.getFormControl()?.checkValidity() ?? true;
  }

  /** Marks the control as interacted, updates invalid state, and reports validity. */
  reportValidity(): boolean {
    this.markTouched();
    this.syncValidity();
    return this.internals?.reportValidity() ?? this.getFormControl()?.reportValidity() ?? true;
  }

  /** Sets or clears a custom constraint validation message. */
  setCustomValidity(message: string): void {
    this.#customValidityMessage = message;
    this.getFormControl()?.setCustomValidity(message);
    this.syncValidity();
  }

  /** Tracks `<fieldset disabled>` without mutating the host `disabled` attribute. */
  formDisabledCallback(disabled: boolean): void {
    this.#fieldsetDisabled = disabled;
    const control = this.getFormControl();
    if (control) {
      control.disabled = this.isEffectivelyDisabled();
    }
    this.syncValidity();
  }

  /** Returns the internal native control once created, or `null`. */
  protected abstract getFormControl(): FormControlElement | null;

  /** Returns the visible element validation bubbles and invalid classes attach to. */
  protected getValidityAnchor(): HTMLElement | null {
    return this.getFormControl();
  }

  /** Returns true when disabled by either the host attribute or an ancestor `<fieldset>`. */
  protected isEffectivelyDisabled(): boolean {
    return this.disabled || this.#fieldsetDisabled;
  }

  /** Marks the control as interacted so invalid styling can appear. */
  protected markTouched(): void {
    this.#touched = true;
  }

  /** Resets interaction tracking (e.g. on form reset). */
  protected resetTouched(): void {
    this.#touched = false;
  }

  /** Copies native control validity state into `ElementInternals` and toggles invalid UI. */
  protected syncValidity(): void {
    const control = this.getFormControl();
    if (!control) {
      return;
    }

    control.setCustomValidity(this.#customValidityMessage);
    const disabled = this.isEffectivelyDisabled();
    const isValid = disabled || control.validity.valid;
    const anchor = this.getValidityAnchor();

    if (this.internals) {
      if (isValid) {
        this.internals.setValidity({});
      } else {
        this.internals.setValidity(
          copyValidityFlags(control.validity),
          control.validationMessage,
          anchor ?? undefined,
        );
      }
    }

    const showInvalid = !disabled && this.#touched && !control.validity.valid;
    control.classList.toggle('is-invalid', showInvalid);
    if (showInvalid) {
      control.setAttribute('aria-invalid', 'true');
    } else {
      control.removeAttribute('aria-invalid');
    }
    if (anchor && anchor !== control) {
      anchor.classList.toggle('is-invalid', showInvalid);
      if (showInvalid) {
        anchor.setAttribute('aria-invalid', 'true');
      } else {
        anchor.removeAttribute('aria-invalid');
      }
    }
  }

  /**
   * Bridges host `aria-label` or external `<label for="...">` elements to the
   * internal control across the Shadow DOM boundary.
   */
  protected syncAccessibleName(root: ShadowRoot, control: HTMLElement): void {
    if ('referenceTarget' in root) {
      (root as ShadowRootWithRefTarget).referenceTarget = control.id || 'control';
    }

    const hostAriaLabel = this.getAttribute('aria-label');
    if (hostAriaLabel !== null) {
      control.setAttribute('aria-label', hostAriaLabel);
      if ('ariaLabelledByElements' in control) {
        control.ariaLabelledByElements = null;
      }
      return;
    }

    const labels = this.#collectLabels();
    if ('ariaLabelledByElements' in control) {
      control.ariaLabelledByElements = labels.length > 0 ? labels : null;
    }

    // Mirror label text as aria-label so 2023 browsers and axe-core (which does not
    // yet inspect the JS-only ariaLabelledByElements property) see the accessible name.
    const labelText = labels
      .map((label) => label.textContent?.trim() ?? '')
      .filter(Boolean)
      .join(' ');
    if (labelText) {
      control.setAttribute('aria-label', labelText);
    } else {
      control.removeAttribute('aria-label');
    }
  }

  #collectLabels(): Element[] {
    const internalLabels = this.internals?.labels
      ? Array.from(this.internals.labels).filter((node): node is Element => node instanceof Element)
      : [];
    if (internalLabels.length > 0) {
      return internalLabels;
    }

    // When ShadowRoot.referenceTarget is set, Chromium redirects `<label for>` away from
    // internals.labels, so fall back to querying labels in the host's own tree.
    const labels: Element[] = [];
    const rootNode = this.getRootNode();
    if (
      this.id &&
      (rootNode instanceof Document || rootNode instanceof ShadowRoot) &&
      typeof CSS !== 'undefined' &&
      typeof CSS.escape === 'function'
    ) {
      const explicit = rootNode.querySelectorAll(`label[for="${CSS.escape(this.id)}"]`);
      labels.push(...Array.from(explicit));
    }
    const implicit = this.closest('label');
    if (implicit && !labels.includes(implicit)) {
      labels.push(implicit);
    }
    return labels;
  }

  /** Re-dispatches a composed `change` event from the host (native `change` does not cross Shadow DOM). */
  protected dispatchChange(): void {
    this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  }

  /** Sets or removes an attribute based on whether `value` is `null`. */
  protected syncOptionalAttr(el: Element, name: string, value: string | null): void {
    if (value === null) {
      el.removeAttribute(name);
    } else {
      el.setAttribute(name, value);
    }
  }
}
