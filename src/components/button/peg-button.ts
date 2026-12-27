import { createStyleSheet, defineElement, PegElement } from '../../base/peg-element.ts';
import {
  type ButtonType,
  type ButtonVariant,
  validateButtonAttributes,
} from '../../base/validators.ts';
import buttonCss from './peg-button.css';

const styles = createStyleSheet(buttonCss);

const MIN_PRESS_HOLD_MS = 65;
const CENTER_SCALE = 0.958;
const EDGE_SCALE_DELTA = 0.012;
const CONTENT_SCALE_RATIO = 0.43;
const CENTER_CONTENT_SCALE = 1 - (1 - CENTER_SCALE) * CONTENT_SCALE_RATIO;
const MAX_DROP_PX = 10.5;
const MIN_TILT_DEG = 7.5;
const MAX_TILT_DEG = 18;
const TILT_EXPONENT = 0.8;
const PARALLAX_X_PX = 1.2;
const PARALLAX_Y_PX = 1;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function ensureControlLayers(control: HTMLButtonElement | HTMLAnchorElement): void {
  if (!control.querySelector('.surface')) {
    const surface = document.createElement('span');
    surface.className = 'surface';
    surface.setAttribute('aria-hidden', 'true');
    control.prepend(surface);
  }

  if (!control.querySelector('.content')) {
    const content = document.createElement('span');
    content.className = 'content';
    for (const child of [...control.childNodes]) {
      if (
        child instanceof HTMLElement &&
        (child.classList.contains('surface') || child.classList.contains('loader'))
      ) {
        continue;
      }
      content.append(child);
    }
    control.append(content);
  }
}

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
    'loading',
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
  #pressActive = false;
  #pressedAt = 0;
  #releaseTimer: number | null = null;
  #loaderExitTimer: number | null = null;
  #loaderCleanup: (() => void) | null = null;

  constructor() {
    super();
    this.#root = this.attachShadowRoot(styles);
    this.addEventListener('click', this.#handleClick);
    this.addEventListener('pointerdown', this.#handlePointerDown);
    this.addEventListener('pointermove', this.#handlePointerMove);
    this.addEventListener('pointerup', this.#handlePressEnd);
    this.addEventListener('pointercancel', this.#handlePressEnd);
    this.addEventListener('pointerleave', this.#handlePressEnd);
    this.addEventListener('keydown', this.#handleKeyDown);
    this.addEventListener('keyup', this.#handleKeyUp);
    this.addEventListener('blur', this.#handlePressEnd);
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

  /** Whether the button is in its visual loading state (`aria-busy="true"`). Does not force `disabled`. */
  get loading(): boolean {
    return this.hasAttribute('loading');
  }

  set loading(value: boolean) {
    this.reflectBooleanAttr('loading', value);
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
    this.#syncControl(true);
  }

  disconnectedCallback(): void {
    this.#clearPress();
    this.#clearLoaderExit();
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
    if (disabled) {
      this.#clearPress();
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
      ensureControlLayers(existing);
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
    const surface = document.createElement('span');
    surface.className = 'surface';
    surface.setAttribute('aria-hidden', 'true');
    const content = document.createElement('span');
    content.className = 'content';
    const iconSlot = document.createElement('slot');
    iconSlot.name = 'icon';
    content.append(iconSlot, document.createElement('slot'));
    control.append(surface, content);

    if (existing) {
      this.#clearPress();
      this.#clearLoaderExit();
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

  #getTransitionDurationMs(): number {
    if (this.#isReducedMotion()) {
      return 0;
    }
    const raw = getComputedStyle(this).getPropertyValue('--peg-transition-duration').trim();
    const num = parseFloat(raw);
    if (!Number.isFinite(num) || num <= 0) {
      return 0;
    }
    return raw.endsWith('ms') ? num : num * 1000;
  }

  #clearLoaderExit(): void {
    if (this.#loaderExitTimer !== null) {
      window.clearTimeout(this.#loaderExitTimer);
      this.#loaderExitTimer = null;
    }
    if (this.#loaderCleanup) {
      const cleanup = this.#loaderCleanup;
      this.#loaderCleanup = null;
      cleanup();
    }
  }

  #syncLoading(control: HTMLButtonElement | HTMLAnchorElement, immediate: boolean): void {
    const loading = this.loading;
    if (loading) {
      control.setAttribute('aria-busy', 'true');
      this.#clearLoaderExit();
      const existing = control.querySelector<HTMLElement>('.loader');
      if (existing) {
        existing.classList.add('is-visible');
      } else {
        const loader = document.createElement('span');
        loader.className = 'loader';
        loader.setAttribute('aria-hidden', 'true');
        const dots = document.createElement('span');
        dots.className = 'loader-dots';
        dots.append(
          document.createElement('span'),
          document.createElement('span'),
          document.createElement('span'),
        );
        loader.append(dots);
        control.append(loader);
        if (immediate || this.#isReducedMotion()) {
          loader.classList.add('is-visible');
        } else {
          // Commit the off-position starting state so the enter transition plays cleanly.
          void loader.offsetWidth;
          loader.classList.add('is-visible');
        }
      }
    } else {
      control.removeAttribute('aria-busy');
      const existing = control.querySelector<HTMLElement>('.loader');
      if (existing) {
        this.#clearLoaderExit();
        if (immediate || this.#isReducedMotion()) {
          existing.remove();
        } else {
          const finishExit = () => {
            this.#clearLoaderExit();
            existing.remove();
          };
          const onEnd = (event: TransitionEvent) => {
            if (event.target === existing && event.propertyName === 'opacity') {
              finishExit();
            }
          };
          existing.addEventListener('transitionend', onEnd);
          this.#loaderCleanup = () => {
            existing.removeEventListener('transitionend', onEnd);
          };
          this.#loaderExitTimer = window.setTimeout(
            finishExit,
            Math.ceil(this.#getTransitionDurationMs() * 2) + 60,
          );
          existing.classList.remove('is-visible');
        }
      }
    }

    if (this.internals && 'states' in this.internals && this.internals.states) {
      if (loading) {
        this.internals.states.add('loading');
      } else {
        this.internals.states.delete('loading');
      }
    }
  }

  #syncControl(immediate = false): void {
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
    this.#syncLoading(control, immediate);
    if (this.#isEffectivelyDisabled()) {
      this.#clearPress();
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

  #clearReleaseTimer(): void {
    if (this.#releaseTimer !== null) {
      window.clearTimeout(this.#releaseTimer);
      this.#releaseTimer = null;
    }
  }

  #clearPress(): void {
    this.#clearReleaseTimer();
    this.#pressActive = false;
    this.#control?.classList.remove('is-pressed', 'is-dragging');
  }

  #setPressVars(
    rx: number,
    ry: number,
    scale: number,
    contentScale: number,
    tx: number,
    ty: number,
  ): void {
    if (!this.#control) {
      return;
    }
    this.#control.style.setProperty('--_rx', `${rx.toFixed(2)}deg`);
    this.#control.style.setProperty('--_ry', `${ry.toFixed(2)}deg`);
    this.#control.style.setProperty('--_scale', scale.toFixed(3));
    this.#control.style.setProperty('--_content-scale', contentScale.toFixed(3));
    this.#control.style.setProperty('--_tx', `${tx.toFixed(2)}px`);
    this.#control.style.setProperty('--_ty', `${ty.toFixed(2)}px`);
  }

  #applyPinTilt(clientX: number, clientY: number): void {
    if (!this.#control) {
      return;
    }
    const rect = this.#control.getBoundingClientRect();
    const hw = rect.width / 2;
    const hh = rect.height / 2;
    const cx = rect.left + hw;
    const cy = rect.top + hh;

    const nx = hw > 0 ? clamp((clientX - cx) / hw, -1, 1) : 0;
    const ny = hh > 0 ? clamp((clientY - cy) / hh, -1, 1) : 0;

    // Gentle curve so mid-edge clicks tilt easily while dead center stays level.
    const ex = Math.sign(nx) * Math.pow(Math.abs(nx), TILT_EXPONENT);
    const ey = Math.sign(ny) * Math.pow(Math.abs(ny), TILT_EXPONENT);

    // Scale max angle per axis relative to each dimension so wide pills still tilt left/right.
    const maxDegY = clamp(
      Math.atan2(MAX_DROP_PX, Math.max(hw, 1)) * (180 / Math.PI),
      MIN_TILT_DEG,
      MAX_TILT_DEG,
    );
    const maxDegX = clamp(
      Math.atan2(MAX_DROP_PX, Math.max(hh, 1)) * (180 / Math.PI),
      MIN_TILT_DEG,
      MAX_TILT_DEG,
    );

    const rx = -ey * maxDegX;
    const ry = ex * maxDegY;
    const dist = Math.min(1, Math.hypot(nx, ny) / Math.SQRT2);
    const scale = CENTER_SCALE + dist * EDGE_SCALE_DELTA;
    const contentScale = 1 - (1 - scale) * CONTENT_SCALE_RATIO;
    const tx = ex * PARALLAX_X_PX;
    const ty = ey * PARALLAX_Y_PX;

    this.#setPressVars(rx, ry, scale, contentScale, tx, ty);
  }

  #handlePointerDown = (event: PointerEvent): void => {
    if ((event.button !== 0 && event.pointerType === 'mouse') || this.#isEffectivelyDisabled() || this.#isReducedMotion()) {
      return;
    }
    this.#clearReleaseTimer();
    this.#pressActive = true;
    this.#pressedAt = performance.now();
    this.#applyPinTilt(event.clientX, event.clientY);
    this.#control?.classList.remove('is-dragging');
    this.#control?.classList.add('is-pressed');
  };

  #handlePointerMove = (event: PointerEvent): void => {
    if (!this.#pressActive) {
      return;
    }
    this.#control?.classList.add('is-dragging');
    this.#applyPinTilt(event.clientX, event.clientY);
  };

  #handleKeyDown = (event: KeyboardEvent): void => {
    const isSpace = event.key === ' ' && !this.hasAttribute('href');
    if (
      (event.key !== 'Enter' && !isSpace) ||
      event.repeat ||
      this.#isEffectivelyDisabled() ||
      this.#isReducedMotion()
    ) {
      return;
    }
    this.#clearReleaseTimer();
    this.#pressActive = true;
    this.#pressedAt = performance.now();
    this.#setPressVars(0, 0, CENTER_SCALE, CENTER_CONTENT_SCALE, 0, 0);
    this.#control?.classList.remove('is-dragging');
    this.#control?.classList.add('is-pressed');
  };

  #handleKeyUp = (event: KeyboardEvent): void => {
    const isSpace = event.key === ' ' && !this.hasAttribute('href');
    if (event.key === 'Enter' || isSpace) {
      this.#handlePressEnd();
    }
  };

  #handlePressEnd = (): void => {
    if (!this.#pressActive) {
      return;
    }
    this.#pressActive = false;
    this.#clearReleaseTimer();

    const remaining = Math.max(0, MIN_PRESS_HOLD_MS - (performance.now() - this.#pressedAt));
    if (remaining === 0) {
      this.#control?.classList.remove('is-pressed', 'is-dragging');
      return;
    }
    this.#releaseTimer = window.setTimeout(() => {
      this.#releaseTimer = null;
      this.#control?.classList.remove('is-pressed', 'is-dragging');
    }, remaining);
  };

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
