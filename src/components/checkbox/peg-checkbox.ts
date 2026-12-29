import { createEl, createStyleSheet, createSvg, defineElement } from '../../base/peg-element.ts';
import { PegCheckableElement } from '../../base/peg-checkable-element.ts';
import checkboxCss from './peg-checkbox.css';

const styles = createStyleSheet(checkboxCss);

type CheckboxVisualState = 'unchecked' | 'checked' | 'indeterminate';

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
    hit = createEl('span', { class: 'hit' });
    control.replaceWith(hit);
    hit.append(control);
  }

  let box = hit.querySelector<HTMLSpanElement>('.box');
  if (!box) {
    box = createEl('span', { class: 'box', part: 'box', 'aria-hidden': 'true' });
    hit.append(box);
  }

  if (!box.querySelector('.fill')) {
    box.prepend(createEl('span', { class: 'fill' }));
  }

  let svg = box.querySelector<SVGSVGElement>('.mark');
  if (!svg) {
    svg = createSvg(
      [
        ['path', { class: 'check', d: 'M3.6 8.3L6.6 11.3L12.4 4.9' }],
        ['path', { class: 'dash', d: 'M4.2 8H11.8' }],
      ],
      '1',
      '0 0 16 16',
    );
    svg.setAttribute('class', 'mark');
    svg.removeAttribute('stroke');
    svg.removeAttribute('stroke-width');
    svg.removeAttribute('stroke-linecap');
    svg.removeAttribute('stroke-linejoin');
    svg.removeAttribute('aria-hidden');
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
    'aria-labelledby',
    'aria-describedby',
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
  #suppressMotion = false;
  #lastBurstAngle = 0;

  constructor() {
    super(styles);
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
      super.formResetCallback();
      this.#lastVisualState = this.#getVisualState();
    } finally {
      this.#suppressMotion = false;
    }
  }

  protected override getBumpTarget(): HTMLElement | null {
    return this.#box;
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

  #triggerRise(state: 'checked' | 'indeterminate'): void {
    const target = state === 'indeterminate' ? this.#dash : this.#check;
    if (!target || this.isEffectivelyDisabled() || this.isReducedMotion()) {
      return;
    }
    // Force reflow so rapid check/indeterminate swaps cleanly restart the rise animation.
    void target.getBoundingClientRect();
    target.classList.add('is-rising');
  }

  #triggerBurst(state: 'checked' | 'indeterminate'): void {
    if (!this.#hit || this.isEffectivelyDisabled() || this.isReducedMotion()) {
      return;
    }
    if (!this.#burst) {
      const burst = createEl('span', { class: 'burst', 'aria-hidden': 'true' });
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

  #handleAnimationEnd = (event: AnimationEvent): void => {
    if (event.animationName === 'peg-seat-rise') {
      this.#clearRise();
    } else if (
      event.animationName === 'peg-burst-check' ||
      event.animationName === 'peg-burst-indet'
    ) {
      this.#clearBurst();
    }
  };
}

defineElement('peg-checkbox', PegCheckbox);

declare global {
  interface HTMLElementTagNameMap {
    'peg-checkbox': PegCheckbox;
  }
}
