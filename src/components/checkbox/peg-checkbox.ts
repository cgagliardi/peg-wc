import { createStyleSheet, defineElement } from '../../base/peg-element.ts';
import { PegCheckableElement } from '../../base/peg-checkable-element.ts';
import checkboxCss from './peg-checkbox.css';

const styles = createStyleSheet(checkboxCss);
const SVG_NS = 'http://www.w3.org/2000/svg';

type CheckboxVisualState = 'unchecked' | 'checked' | 'indeterminate';

function createSvgPath(className: string, d: string): SVGPathElement {
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('class', className);
  path.setAttribute('pathLength', '1');
  path.setAttribute('d', d);
  return path;
}

function ensureCheckboxLayers(control: HTMLInputElement): {
  hit: HTMLSpanElement;
  box: HTMLSpanElement;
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

  if (!box.querySelector('.mark')) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'mark');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('fill', 'none');
    svg.append(
      createSvgPath('check', 'M3.5 8.4L6.6 11.5L12.5 4.8'),
      createSvgPath('dash', 'M4 8H12'),
    );
    box.append(svg);
  }

  return { hit, box };
}

/**
 * Form-associated checkbox supporting both inline slotted label text and external
 * `<label for="...">` associations, the `indeterminate` JS state, and opt-in
 * `sparks` burst feedback on check/indeterminate transitions.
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
  #mounted = false;
  #lastVisualState: CheckboxVisualState = 'unchecked';
  #wasInvalid = false;
  #suppressSparks = false;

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
      this.#clearBurst();
      this.#box?.classList.remove('is-bumping');
    }
  }

  override formResetCallback(): void {
    this.#suppressSparks = true;
    try {
      this.#indeterminate = false;
      const control = this.getInputControl();
      if (control) {
        control.indeterminate = false;
      }
      this.#clearBurst();
      this.#box?.classList.remove('is-bumping');
      super.formResetCallback();
      this.#lastVisualState = this.#getVisualState();
    } finally {
      this.#suppressSparks = false;
    }
  }

  protected override onControlCreated(control: HTMLInputElement): void {
    const { hit, box } = ensureCheckboxLayers(control);
    control.indeterminate = this.#indeterminate;
    hit.addEventListener('animationend', this.#handleAnimationEnd);
    this.#hit = hit;
    this.#box = box;
    this.#burst = hit.querySelector<HTMLSpanElement>('.burst');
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
    if (!this.#mounted || this.#suppressSparks) {
      return;
    }
    if (next === 'unchecked') {
      this.#clearBurst();
      return;
    }
    if (this.sparks) {
      this.#triggerBurst(next);
    }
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
    if (event.animationName === 'peg-burst-check' || event.animationName === 'peg-burst-indet') {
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
