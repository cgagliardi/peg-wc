import { createStyleSheet, defineElement } from '../../base/peg-element.ts';
import { PegCheckableElement } from '../../base/peg-checkable-element.ts';
import checkboxCss from './peg-checkbox.css';

const styles = createStyleSheet(checkboxCss);
const SVG_NS = 'http://www.w3.org/2000/svg';

type CheckboxVisualState = 'unchecked' | 'checked' | 'indeterminate';

function createSvgPath(className: string, d: string): SVGPathElement {
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('class', className);
  path.setAttribute('d', d);
  return path;
}

function ensureCheckboxLayers(control: HTMLInputElement): {
  hit: HTMLSpanElement;
  box: HTMLSpanElement;
  check: SVGPathElement | null;
  dash: SVGPathElement | null;
} {
  let hit =
    control.parentElement instanceof HTMLSpanElement &&
    control.parentElement.classList.contains('hit')
      ? control.parentElement
      : null;

  if (!hit) {
    hit = document.createElement('span');
    hit.className = 'hit';
    control.replaceWith(hit);
    hit.append(control);
  }

  let box = hit.querySelector<HTMLSpanElement>('.box');
  if (!box) {
    box = document.createElement('span');
    box.className = 'box';
    box.setAttribute('part', 'box');
    box.setAttribute('aria-hidden', 'true');
    hit.append(box);
  }

  if (!box.querySelector('.fill')) {
    const fill = document.createElement('span');
    fill.className = 'fill';
    box.prepend(fill);
  }

  let svg = box.querySelector<SVGSVGElement>('.mark');
  if (!svg) {
    svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'mark');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('fill', 'none');
    svg.append(
      createSvgPath('check', 'M3.6 8.3L6.6 11.3L12.4 4.9'),
      createSvgPath('dash', 'M4.2 8H11.8'),
    );
    box.append(svg);
  }

  return {
    hit,
    box,
    check: svg.querySelector<SVGPathElement>('.check'),
    dash: svg.querySelector<SVGPathElement>('.dash'),
  };
}

/**
 * Form-associated checkbox supporting both inline slotted label text and external
 * `<label for="...">` associations, the `indeterminate` JS state, seated 3D
 * squircle radial-bloom feedback, and opt-in `sparks` burst feedback on
 * check/indeterminate transitions.
 */
export class PegCheckbox extends PegCheckableElement {
  static observedAttributes = [
    'name',
    'value',
    'checked',
    'disabled',
    'required',
    'sparks',
    'aria-label',
  ] as const;

  protected readonly inputType = 'checkbox';
  #indeterminate = false;
  #hit: HTMLSpanElement | null = null;
  #box: HTMLSpanElement | null = null;
  #burst: HTMLSpanElement | null = null;
  #check: SVGPathElement | null = null;
  #dash: SVGPathElement | null = null;
  #mounted = false;
  #lastVisualState: CheckboxVisualState = 'unchecked';
  #wasInvalid = false;
  #suppressMotion = false;
  #lastBurstAngle = 0;

  constructor() {
    super(styles);
    this.addEventListener('invalid', () => {
      this.#triggerBump();
    });
  }

  /** Enables the opt-in peg-dot confetti burst when checked or set indeterminate. */
  get sparks(): boolean {
    return this.hasAttribute('sparks');
  }

  set sparks(value: boolean) {
    this.reflectBooleanAttr('sparks', value);
  }

  /** Visual indeterminate state (cleared automatically on user toggle). */
  get indeterminate(): boolean {
    return this.getInputControl()?.indeterminate ?? this.#indeterminate;
  }

  set indeterminate(value: boolean) {
    this.#indeterminate = Boolean(value);
    const control = this.getInputControl();
    if (control) {
      control.indeterminate = this.#indeterminate;
    }
    this.#syncVisualState();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    const control = this.getInputControl();
    if (control) {
      control.indeterminate = this.#indeterminate;
    }
    this.#lastVisualState = this.#getVisualState();
    this.#mounted = true;
  }

  /** Clears transient animation state when detached. */
  disconnectedCallback(): void {
    this.#mounted = false;
    this.#clearRise();
    this.#clearBurst();
    this.#box?.classList.remove('is-bumping');
  }

  override attributeChangedCallback(
    name: string,
    oldValue: string | null,
    newValue: string | null,
  ): void {
    super.attributeChangedCallback(name, oldValue, newValue);
    if (name === 'sparks' && !this.sparks) {
      this.#clearBurst();
    }
  }

  override formDisabledCallback(disabled: boolean): void {
    super.formDisabledCallback(disabled);
    if (disabled) {
      this.#clearRise();
      this.#clearBurst();
      this.#box?.classList.remove('is-bumping');
    }
  }

  override formResetCallback(): void {
    this.#suppressMotion = true;
    try {
      this.#indeterminate = false;
      const control = this.getInputControl();
      if (control) {
        control.indeterminate = false;
      }
      this.#clearRise();
      this.#clearBurst();
      this.#box?.classList.remove('is-bumping');
      super.formResetCallback();
      this.#lastVisualState = this.#getVisualState();
    } finally {
      this.#suppressMotion = false;
    }
  }

  protected override onControlCreated(control: HTMLInputElement): void {
    const { hit, box, check, dash } = ensureCheckboxLayers(control);
    control.indeterminate = this.#indeterminate;
    hit.addEventListener('animationend', this.#handleAnimationEnd);
    this.#hit = hit;
    this.#box = box;
    this.#burst = hit.querySelector<HTMLSpanElement>('.burst');
    this.#check = check;
    this.#dash = dash;
  }

  protected override activateFromHostClick(): void {
    this.#indeterminate = false;
    const control = this.getInputControl();
    if (control) {
      control.indeterminate = false;
    }
    super.activateFromHostClick();
  }

  protected override onCheckedChanged(): void {
    const control = this.getInputControl();
    if (control) {
      this.#indeterminate = control.indeterminate;
    }
    super.onCheckedChanged();
    this.#syncVisualState();
  }

  protected override syncValidity(): void {
    super.syncValidity();
    const showInvalid = this.getInputControl()?.classList.contains('is-invalid') ?? false;
    if (showInvalid && !this.#wasInvalid) {
      this.#triggerBump();
    }
    this.#wasInvalid = showInvalid;
  }

  #getVisualState(): CheckboxVisualState {
    if (this.indeterminate) {
      return 'indeterminate';
    }
    return this.checked ? 'checked' : 'unchecked';
  }

  #syncVisualState(): void {
    const next = this.#getVisualState();
    if (next === this.#lastVisualState) {
      return;
    }
    this.#lastVisualState = next;
    if (!this.#mounted || this.#suppressMotion) {
      return;
    }
    this.#clearRise();
    if (next === 'unchecked') {
      this.#clearBurst();
      return;
    }
    this.#triggerRise(next);
    if (this.sparks) {
      this.#triggerBurst(next);
    }
  }

  #clearRise(): void {
    this.#check?.classList.remove('is-rising');
    this.#dash?.classList.remove('is-rising');
  }

  #clearBurst(): void {
    this.#burst?.classList.remove('is-bursting-check', 'is-bursting-indet');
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

  #triggerRise(state: 'checked' | 'indeterminate'): void {
    const target = state === 'indeterminate' ? this.#dash : this.#check;
    if (!target || this.isEffectivelyDisabled() || this.#isReducedMotion()) {
      return;
    }
    // Force reflow so rapid check/indeterminate swaps cleanly restart the rise animation.
    void target.getBoundingClientRect();
    target.classList.add('is-rising');
  }

  #triggerBurst(state: 'checked' | 'indeterminate'): void {
    if (!this.#hit || this.isEffectivelyDisabled() || this.#isReducedMotion()) {
      return;
    }
    if (!this.#burst) {
      const burst = document.createElement('span');
      burst.className = 'burst';
      burst.setAttribute('aria-hidden', 'true');
      const control = this.getInputControl();
      if (control) {
        control.after(burst);
      } else {
        this.#hit.prepend(burst);
      }
      this.#burst = burst;
    }
    if (state === 'checked') {
      // Advance past the previous angle so 3-fold-symmetric sparks always feel visibly fresh.
      this.#lastBurstAngle = (this.#lastBurstAngle + 28 + Math.random() * 64) % 360;
      this.#burst.style.setProperty('--_burst-rot', `${this.#lastBurstAngle.toFixed(1)}deg`);
    } else {
      const angle = Math.random() * 36 - 18;
      this.#burst.style.setProperty('--_burst-rot', `${angle.toFixed(1)}deg`);
    }
    this.#burst.classList.remove('is-bursting-check', 'is-bursting-indet');
    void this.#burst.offsetWidth;
    this.#burst.classList.add(
      state === 'indeterminate' ? 'is-bursting-indet' : 'is-bursting-check',
    );
  }

  #triggerBump(): void {
    if (!this.#box || this.isEffectivelyDisabled() || this.#isReducedMotion()) {
      return;
    }
    // Force reflow so repeated invalid submits cleanly restart the bump animation.
    this.#box.classList.remove('is-bumping');
    void this.#box.offsetWidth;
    this.#box.classList.add('is-bumping');
  }

  #handleAnimationEnd = (event: AnimationEvent): void => {
    if (event.animationName === 'peg-seat-rise') {
      this.#clearRise();
    } else if (
      event.animationName === 'peg-burst-check' ||
      event.animationName === 'peg-burst-indet'
    ) {
      this.#clearBurst();
    } else if (event.animationName === 'peg-bump') {
      this.#box?.classList.remove('is-bumping');
    }
  };
}

defineElement('peg-checkbox', PegCheckbox);

declare global {
  interface HTMLElementTagNameMap {
    'peg-checkbox': PegCheckbox;
  }
}
