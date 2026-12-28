import { createStyleSheet } from './peg-element.ts';
import { PegFormElement } from './peg-form-element.ts';
import textFieldCss from './peg-text-field.css';

/** Shared constructable stylesheet for recessed text-entry controls (`<peg-input>`, `<peg-textarea>`). */
export const textFieldStyles = createStyleSheet(textFieldCss);

function ensureFieldLayers(
  root: ShadowRoot,
  control: HTMLInputElement | HTMLTextAreaElement,
): HTMLDivElement {
  let field =
    control.parentElement instanceof HTMLDivElement && control.parentElement.classList.contains('field')
      ? control.parentElement
      : root.querySelector<HTMLDivElement>('.field');

  if (!field) {
    field = document.createElement('div');
    field.className = 'field';
    field.setAttribute('part', 'field');
    if (control.isConnected && control.parentNode === root) {
      control.replaceWith(field);
    } else {
      root.replaceChildren(field);
    }
    field.append(control);
  } else if (control.parentElement !== field) {
    field.append(control);
  }

  let inner = field.querySelector<HTMLSpanElement>('.inner');
  if (!inner) {
    inner = document.createElement('span');
    inner.className = 'inner';
    inner.setAttribute('aria-hidden', 'true');
    field.prepend(inner);
  }

  let ring = field.querySelector<HTMLSpanElement>('.ring');
  if (!ring) {
    ring = document.createElement('span');
    ring.className = 'ring';
    ring.setAttribute('aria-hidden', 'true');
    const ringFill = document.createElement('span');
    ringFill.className = 'ring-fill';
    ring.append(ringFill);
    field.prepend(ring);
  } else if (!ring.querySelector('.ring-fill')) {
    const ringFill = document.createElement('span');
    ringFill.className = 'ring-fill';
    ring.append(ringFill);
  }

  return field;
}

/**
 * Shared base class for single- and multi-line text controls providing the
 * recessed slot shell, click-origin focus ring sweep, and invalid bump.
 */
export abstract class PegTextFieldElement<
  T extends HTMLInputElement | HTMLTextAreaElement,
> extends PegFormElement {
  #root: ShadowRoot | null = null;
  #field: HTMLDivElement | null = null;
  #textControl: T | null = null;
  #pointerFocusPending = false;
  #wasInvalid = false;
  #originX: number | null = null;
  #originY: number | null = null;

  constructor() {
    super();
    this.addEventListener('invalid', () => {
      this.#triggerBump();
    });
  }

  /** Focuses the internal text control instead of any leading focusable adornment. */
  override focus(options?: FocusOptions): void {
    if (this.#textControl && !this.isEffectivelyDisabled()) {
      this.#textControl.focus(options);
    } else {
      super.focus(options);
    }
  }

  /** Clears transient animation state when detached. */
  disconnectedCallback(): void {
    this.#pointerFocusPending = false;
    this.#field?.classList.remove('is-focused', 'is-sweeping', 'is-retracting', 'is-bumping');
  }

  /** Syncs fieldset disabled state onto the recessed `.field` shell. */
  override formDisabledCallback(disabled: boolean): void {
    super.formDisabledCallback(disabled);
    this.#field?.classList.toggle('is-disabled', this.isEffectivelyDisabled());
    if (disabled) {
      this.#field?.classList.remove('is-focused', 'is-sweeping', 'is-retracting', 'is-bumping');
    }
  }

  /** Mirrors invalid state onto `.field` and triggers the bump when entering invalid state. */
  protected override syncValidity(): void {
    super.syncValidity();
    const showInvalid = this.#textControl?.classList.contains('is-invalid') ?? false;
    this.#field?.classList.toggle('is-invalid', showInvalid);
    if (showInvalid && !this.#wasInvalid) {
      this.#triggerBump();
    }
    this.#wasInvalid = showInvalid;
  }

  /** Ensures `.field` / `.ring` / `.inner` layers wrap `control` and binds focus-sweep listeners. */
  protected bindFieldControl(root: ShadowRoot, control: T): HTMLDivElement {
    const field = ensureFieldLayers(root, control);
    field.addEventListener('pointerdown', this.#handlePointerDown);
    field.addEventListener('animationend', this.#handleAnimationEnd);
    control.addEventListener('focus', this.#handleFocus);
    this.#root = root;
    this.#field = field;
    this.#textControl = control;
    return field;
  }

  /** Syncs disabled and readonly visual classes onto the `.field` shell. */
  protected syncFieldState(readOnly: boolean): void {
    this.#field?.classList.toggle('is-disabled', this.isEffectivelyDisabled());
    this.#field?.classList.toggle('is-readonly', readOnly);
  }

  /** Returns true when `event` originated inside an interactive adornment rather than the text control. */
  protected isInteractiveEvent(event: Event): boolean {
    for (const node of event.composedPath()) {
      if (node === this.#textControl) {
        return false;
      }
      if (node === this.#field || node === this) {
        return false;
      }
      if (
        node instanceof Element &&
        node.matches('button, a[href], input, select, textarea, peg-button, [tabindex]') &&
        node.getAttribute('tabindex') !== '-1'
      ) {
        return true;
      }
    }
    return false;
  }

  /** Cleans up focus-sweep state and triggers reverse retract on blur. */
  protected handleFieldBlur(): void {
    if (!this.#field) {
      return;
    }
    this.#field.classList.remove('is-focused', 'is-sweeping');
    if (!this.isEffectivelyDisabled() && !this.#isReducedMotion()) {
      const rect = this.#field.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const x = this.#originX !== null ? Math.min(this.#originX, rect.width) : rect.width / 2;
        const y = this.#originY !== null ? Math.min(this.#originY, rect.height) : rect.height / 2;
        this.#setOrigin(x, y, rect);
      }
      this.#field.classList.remove('is-retracting');
      this.#field.classList.add('is-retracting');
    }
  }

  #isReducedMotion(): boolean {
    if (typeof window === 'undefined') {
      return true;
    }
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return true;
    }
    const duration = getComputedStyle(this).getPropertyValue('--peg-transition-duration').trim();
    return duration === '0s' || duration === '0ms' || duration === '0';
  }

  #setOrigin(x: number, y: number, rect: DOMRect): void {
    if (!this.#field) {
      return;
    }
    this.#originX = x;
    this.#originY = y;
    const radius = Math.hypot(Math.max(x, rect.width - x), Math.max(y, rect.height - y)) + 4;
    this.#field.style.setProperty('--_fx', `${x.toFixed(1)}px`);
    this.#field.style.setProperty('--_fy', `${y.toFixed(1)}px`);
    this.#field.style.setProperty('--_fr', `${radius.toFixed(1)}px`);
  }

  #triggerBump(): void {
    if (!this.#field || this.isEffectivelyDisabled() || this.#isReducedMotion()) {
      return;
    }
    // Force reflow so repeated invalid submits cleanly restart the bump animation.
    this.#field.classList.remove('is-bumping');
    void this.#field.offsetWidth;
    this.#field.classList.add('is-bumping');
  }

  #handlePointerDown = (event: PointerEvent): void => {
    if (
      !this.#field ||
      !this.#root ||
      (event.button !== 0 && event.pointerType === 'mouse') ||
      this.isEffectivelyDisabled() ||
      this.isInteractiveEvent(event) ||
      this.#root.activeElement === this.#textControl
    ) {
      return;
    }
    const rect = this.#field.getBoundingClientRect();
    const x = Math.min(Math.max(event.clientX - rect.left, 0), rect.width);
    const y = Math.min(Math.max(event.clientY - rect.top, 0), rect.height);
    this.#setOrigin(x, y, rect);

    this.#pointerFocusPending = true;
    requestAnimationFrame(() => {
      this.#pointerFocusPending = false;
    });
  };

  #handleFocus = (): void => {
    this.#field?.classList.add('is-focused');
    if (!this.#pointerFocusPending && this.#field) {
      const rect = this.#field.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        this.#setOrigin(rect.width / 2, rect.height / 2, rect);
      } else {
        this.#originX = null;
        this.#originY = null;
        this.#field.style.setProperty('--_fx', '50%');
        this.#field.style.setProperty('--_fy', '50%');
        this.#field.style.setProperty('--_fr', '200px');
      }
    }
    this.#pointerFocusPending = false;

    if (this.#field && !this.isEffectivelyDisabled() && !this.#isReducedMotion()) {
      this.#field.classList.remove('is-retracting', 'is-sweeping');
      this.#field.classList.add('is-sweeping');
    }
  };

  #handleAnimationEnd = (event: AnimationEvent): void => {
    if (event.animationName === 'fill-expand') {
      this.#field?.classList.remove('is-sweeping');
    } else if (event.animationName === 'fill-retract') {
      this.#field?.classList.remove('is-retracting');
    } else if (event.animationName === 'peg-bump') {
      this.#field?.classList.remove('is-bumping');
    }
  };
}
