import {
  createEl,
  createStyleSheet,
  PegElement,
  syncAriaReferences,
  syncCustomState,
} from '../../base/peg-element.ts';
import buttonBaseCss from './peg-button-base.css';

/** Shared constructable stylesheet for `<peg-button>` and `<peg-toggle-button>`. */
export const buttonBaseStyles = createStyleSheet(buttonBaseCss);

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

/** Toggles `.icon-only` and the guarded `icon-only` custom state on a button control. */
export function syncIconOnlyState(
  control: HTMLElement,
  internals: ElementInternals | null,
  iconOnly: boolean,
): void {
  control.classList.toggle('icon-only', iconOnly);
  syncCustomState(internals, 'icon-only', iconOnly);
}

/**
 * Shared base class for button-like primitives (`<peg-button>`, `<peg-toggle-button>`).
 * Provides disabled/fieldset tracking, ARIA reference bridging, base shadow layers,
 * and the layered Pin-Pivot 3D press interaction.
 */
export abstract class PegButtonBase extends PegElement {
  static formAssociated = true;

  #fieldsetDisabled = false;
  #pressActive = false;
  #pressedAt = 0;
  #releaseTimer: number | null = null;

  constructor() {
    super();
    this.addEventListener('pointerdown', this.#handlePointerDown);
    this.addEventListener('pointermove', this.#handlePointerMove);
    this.addEventListener('pointerup', this.#handlePressEnd);
    this.addEventListener('pointercancel', this.#handlePressEnd);
    this.addEventListener('pointerleave', this.#handlePressEnd);
    this.addEventListener('keydown', this.#handleKeyDown);
    this.addEventListener('keyup', this.#handleKeyUp);
    this.addEventListener('blur', this.#handlePressEnd);
  }

  /** Whether the control is disabled via its own `disabled` attribute. */
  get disabled(): boolean {
    return this.hasAttribute('disabled');
  }

  set disabled(value: boolean) {
    this.reflectBooleanAttr('disabled', value);
  }

  /** Form control name submitted alongside `value`. */
  get name(): string {
    return this.getAttribute('name') ?? '';
  }

  set name(value: string) {
    this.setAttribute('name', value);
  }

  /** Associated ancestor `<form>`, if any and `ElementInternals` is available. */
  get form(): HTMLFormElement | null {
    return this.internals?.form ?? null;
  }

  /** Tracks `<fieldset disabled>` without mutating the host `disabled` attribute. */
  formDisabledCallback(disabled: boolean): void {
    this.#fieldsetDisabled = disabled;
    this.onFormDisabledChanged(disabled);
    if (disabled) {
      this.clearPress();
    }
  }

  /** Returns the inner interactive control element participating in 3D press physics. */
  protected abstract getPressControl(): HTMLElement | null;

  /** Whether pressing the Space key activates the control's press effect. */
  protected isSpaceKeyPressEnabled(): boolean {
    return true;
  }

  /** Hook called when enclosing `<fieldset disabled>` state changes. */
  protected onFormDisabledChanged(_disabled: boolean): void {}

  /** Returns `true` when disabled by either host `disabled` or an ancestor `<fieldset disabled>`. */
  protected isEffectivelyDisabled(): boolean {
    return this.disabled || this.#fieldsetDisabled;
  }

  /** Bridges host `aria-label`, `aria-labelledby`, `aria-describedby`, and `referenceTarget`. */
  protected syncButtonAria(root: ShadowRoot, control: HTMLElement): void {
    syncAriaReferences(this, root, control, { includeLabels: false });
  }

  /** Ensures `.surface` and `.content` wrappers exist inside `control` (for DSD upgrades). */
  protected ensureBaseLayers(control: HTMLElement, skipClass?: string): HTMLSpanElement {
    if (!control.querySelector('.surface')) {
      control.prepend(createEl('span', { class: 'surface', 'aria-hidden': 'true' }));
    }

    let content = control.querySelector<HTMLSpanElement>('.content');
    if (!content) {
      content = createEl('span', { class: 'content' });
      for (const child of [...control.childNodes]) {
        if (
          child instanceof HTMLElement &&
          (child.classList.contains('surface') || (skipClass && child.classList.contains(skipClass)))
        ) {
          continue;
        }
        content.append(child);
      }
      control.append(content);
    }
    return content;
  }

  /** Cancels any active press hold timer and clears pressed/dragging classes. */
  protected clearPress(): void {
    this.#clearReleaseTimer();
    this.#pressActive = false;
    this.getPressControl()?.classList.remove('is-pressed', 'is-dragging');
  }

  #clearReleaseTimer(): void {
    if (this.#releaseTimer !== null) {
      window.clearTimeout(this.#releaseTimer);
      this.#releaseTimer = null;
    }
  }

  #setPressVars(
    control: HTMLElement,
    rx: number,
    ry: number,
    scale: number,
    contentScale: number,
    tx: number,
    ty: number,
  ): void {
    control.style.setProperty('--_rx', `${rx.toFixed(2)}deg`);
    control.style.setProperty('--_ry', `${ry.toFixed(2)}deg`);
    control.style.setProperty('--_scale', scale.toFixed(3));
    control.style.setProperty('--_content-scale', contentScale.toFixed(3));
    control.style.setProperty('--_tx', `${tx.toFixed(2)}px`);
    control.style.setProperty('--_ty', `${ty.toFixed(2)}px`);
  }

  #applyPinTilt(control: HTMLElement, clientX: number, clientY: number): void {
    const rect = control.getBoundingClientRect();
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

    this.#setPressVars(control, rx, ry, scale, contentScale, tx, ty);
  }

  #handlePointerDown = (event: PointerEvent): void => {
    const control = this.getPressControl();
    if (
      !control ||
      (event.button !== 0 && event.pointerType === 'mouse') ||
      this.isEffectivelyDisabled() ||
      this.isReducedMotion()
    ) {
      return;
    }
    this.#clearReleaseTimer();
    this.#pressActive = true;
    this.#pressedAt = performance.now();
    this.#applyPinTilt(control, event.clientX, event.clientY);
    control.classList.remove('is-dragging');
    control.classList.add('is-pressed');
  };

  #handlePointerMove = (event: PointerEvent): void => {
    const control = this.getPressControl();
    if (!control || !this.#pressActive) {
      return;
    }
    control.classList.add('is-dragging');
    this.#applyPinTilt(control, event.clientX, event.clientY);
  };

  #handleKeyDown = (event: KeyboardEvent): void => {
    const control = this.getPressControl();
    const isSpace = event.key === ' ' && this.isSpaceKeyPressEnabled();
    if (
      !control ||
      (event.key !== 'Enter' && !isSpace) ||
      event.repeat ||
      this.isEffectivelyDisabled() ||
      this.isReducedMotion()
    ) {
      return;
    }
    this.#clearReleaseTimer();
    this.#pressActive = true;
    this.#pressedAt = performance.now();
    this.#setPressVars(control, 0, 0, CENTER_SCALE, CENTER_CONTENT_SCALE, 0, 0);
    control.classList.remove('is-dragging');
    control.classList.add('is-pressed');
  };

  #handleKeyUp = (event: KeyboardEvent): void => {
    const isSpace = event.key === ' ' && this.isSpaceKeyPressEnabled();
    if (event.key === 'Enter' || isSpace) {
      this.#handlePressEnd();
    }
  };

  #handlePressEnd = (): void => {
    const control = this.getPressControl();
    if (!control || !this.#pressActive) {
      return;
    }
    this.#pressActive = false;
    this.#clearReleaseTimer();

    const remaining = Math.max(0, MIN_PRESS_HOLD_MS - (performance.now() - this.#pressedAt));
    if (remaining === 0) {
      control.classList.remove('is-pressed', 'is-dragging');
      return;
    }
    this.#releaseTimer = window.setTimeout(() => {
      this.#releaseTimer = null;
      this.getPressControl()?.classList.remove('is-pressed', 'is-dragging');
    }, remaining);
  };
}
