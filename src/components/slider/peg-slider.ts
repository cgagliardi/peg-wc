import { createStyleSheet, defineElement } from '../../base/peg-element.ts';
import { type FormControlElement, PegFormElement } from '../../base/peg-form-element.ts';
import { clampSliderValue, validateSliderAttributes } from '../../base/validators.ts';
import sliderCss from './peg-slider.css';

const styles = createStyleSheet(sliderCss);
const MAX_TICK_INTERVALS = 20;

interface SliderLayers {
  wrapper: HTMLDivElement;
  control: HTMLInputElement;
  ticksLayer: HTMLSpanElement;
  thumb: HTMLSpanElement;
}

interface TickEntry {
  el: HTMLSpanElement;
  value: number;
}

function ensureSliderLayers(root: ShadowRoot): SliderLayers {
  let control = root.querySelector<HTMLInputElement>('[part="control"]');
  let wrapper =
    control?.parentElement instanceof HTMLDivElement &&
    control.parentElement.classList.contains('wrapper')
      ? control.parentElement
      : root.querySelector<HTMLDivElement>('.wrapper');

  if (!control) {
    control = document.createElement('input');
    control.id = 'control';
    control.className = 'control';
    control.type = 'range';
    control.setAttribute('part', 'control');
  }

  if (!wrapper) {
    wrapper = document.createElement('div');
    wrapper.className = 'wrapper';
    if (control.isConnected && control.parentNode === root) {
      control.replaceWith(wrapper);
    } else {
      root.replaceChildren(wrapper);
    }
    wrapper.append(control);
  } else if (control.parentElement !== wrapper) {
    wrapper.prepend(control);
  }

  let visual = wrapper.querySelector<HTMLSpanElement>('.visual');
  if (!visual) {
    visual = document.createElement('span');
    visual.className = 'visual';
    visual.setAttribute('aria-hidden', 'true');
    wrapper.append(visual);
  }

  let track = wrapper.querySelector<HTMLSpanElement>('.track');
  if (!track) {
    track = document.createElement('span');
    track.className = 'track';
    track.setAttribute('part', 'track');
    visual.prepend(track);
  } else {
    if (!track.hasAttribute('part')) {
      track.setAttribute('part', 'track');
    }
    if (track.parentElement !== visual) {
      visual.prepend(track);
    }
  }

  if (!track.querySelector('.fill')) {
    const fill = document.createElement('span');
    fill.className = 'fill';
    track.append(fill);
  }

  let ticksLayer = visual.querySelector<HTMLSpanElement>('.ticks');
  if (!ticksLayer) {
    ticksLayer = document.createElement('span');
    ticksLayer.className = 'ticks';
    ticksLayer.hidden = true;
    visual.append(ticksLayer);
  }

  let thumb = visual.querySelector<HTMLSpanElement>('.thumb');
  if (!thumb) {
    thumb = document.createElement('span');
    thumb.className = 'thumb';
    thumb.setAttribute('part', 'thumb');
    visual.append(thumb);
  }

  return { wrapper, control, ticksLayer, thumb };
}

/**
 * Form-associated range slider wrapping a native `<input type="range">` with
 * a framed halo pill thumb, snappy gliding transitions with distance-scaled
 * velocity lean, optional discrete step ticks, pure validation (`min < max`),
 * and step clamping.
 */
export class PegSlider extends PegFormElement {
  static observedAttributes = [
    'name',
    'value',
    'min',
    'max',
    'step',
    'disabled',
    'ticks',
    'aria-label',
  ] as const;

  readonly #root: ShadowRoot;
  #wrapper: HTMLDivElement | null = null;
  #control: HTMLInputElement | null = null;
  #ticksLayer: HTMLSpanElement | null = null;
  #thumb: HTMLSpanElement | null = null;
  #tickNodes: TickEntry[] = [];
  #ticksKey = '';
  #dirty = false;
  #mounted = false;
  #suppressMotion = false;
  #lastValue: number | null = null;
  #pointerActive = false;
  #pointerMoved = false;

  constructor() {
    super();
    this.#root = this.attachShadowRoot(styles);
  }

  /** Minimum slider bound. Defaults to `'0'`. */
  get min(): string {
    return this.getAttribute('min') ?? '0';
  }

  set min(value: string) {
    this.setAttribute('min', value);
  }

  /** Maximum slider bound. Defaults to `'100'`. */
  get max(): string {
    return this.getAttribute('max') ?? '100';
  }

  set max(value: string) {
    this.setAttribute('max', value);
  }

  /** Step increment or `'any'`. Defaults to `'1'`. */
  get step(): string {
    return this.getAttribute('step') ?? '1';
  }

  set step(value: string) {
    this.setAttribute('step', value);
  }

  /** Shows discrete step dots along the track when intervals are `<= 20`. */
  get ticks(): boolean {
    return this.hasAttribute('ticks');
  }

  set ticks(value: boolean) {
    this.toggleAttribute('ticks', Boolean(value));
  }

  /** Current slider value as a string. */
  get value(): string {
    return this.#control?.value ?? this.defaultValue;
  }

  set value(value: string) {
    this.#dirty = true;
    const control = this.#ensureControl();
    const prevValue = this.#lastValue;
    const num = Number(value);
    const next = Number.isFinite(num)
      ? String(clampSliderValue(num, this.#minNum(), this.#maxNum(), this.#stepVal()))
      : this.defaultValue;
    control.value = next;
    this.#syncVisual(control, {
      animate: this.#mounted && !this.#suppressMotion,
      prevValue,
    });
    this.internals?.setFormValue(control.value);
    this.syncValidity();
  }

  /** Numeric value of the slider. */
  get valueAsNumber(): number {
    return Number(this.value);
  }

  set valueAsNumber(value: number) {
    this.value = String(value);
  }

  /** Initial value from `value` attribute, or the snapped midpoint matching native HTML. */
  get defaultValue(): string {
    const min = this.#minNum();
    const max = this.#maxNum();
    const step = this.#stepVal();
    const raw = this.getAttribute('value');
    if (raw !== null && raw.trim() !== '') {
      const parsed = Number(raw);
      if (Number.isFinite(parsed)) {
        return String(clampSliderValue(parsed, min, max, step));
      }
    }
    return String(clampSliderValue((min + max) / 2, min, max, step));
  }

  set defaultValue(value: string) {
    this.setAttribute('value', value);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    const control = this.#ensureControl();
    this.#syncControl(control);
    const current = Number(control.value);
    this.#lastValue = Number.isFinite(current) ? current : null;
    this.#mounted = true;
    this.internals?.setFormValue(control.value);
    this.syncValidity();
    this.syncAccessibleName(this.#root, control);
    queueMicrotask(() => {
      if (this.isConnected && this.#control) {
        this.syncAccessibleName(this.#root, this.#control);
      }
    });
  }

  /** Clears transient animation and drag state when detached. */
  disconnectedCallback(): void {
    this.#mounted = false;
    this.#pointerActive = false;
    this.#pointerMoved = false;
    this.#clearAnimations();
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
    this.#syncControl(control);
    if (name === 'value' && !this.#dirty) {
      this.internals?.setFormValue(control.value);
    }
    this.syncValidity();
    if (name === 'aria-label') {
      this.syncAccessibleName(this.#root, control);
    }
  }

  override formDisabledCallback(disabled: boolean): void {
    super.formDisabledCallback(disabled);
    this.#wrapper?.classList.toggle('is-disabled', this.isEffectivelyDisabled());
    if (disabled) {
      this.#clearAnimations();
    }
  }

  /** Restores the initial `value` (or midpoint) on `<form>` reset without animating. */
  formResetCallback(): void {
    this.#suppressMotion = true;
    try {
      this.#clearAnimations();
      this.#dirty = false;
      const control = this.#ensureControl();
      control.value = this.defaultValue;
      this.#syncVisual(control, { animate: false, prevValue: this.#lastValue });
      this.internals?.setFormValue(control.value);
      this.resetTouched();
      this.syncValidity();
    } finally {
      this.#suppressMotion = false;
    }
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
    return validateSliderAttributes({
      min: this.getAttribute('min'),
      max: this.getAttribute('max'),
      step: this.getAttribute('step'),
    });
  }

  #minNum(): number {
    const val = Number(this.min);
    return Number.isFinite(val) ? val : 0;
  }

  #maxNum(): number {
    const val = Number(this.max);
    return Number.isFinite(val) ? val : 100;
  }

  #stepVal(): number | 'any' {
    if (this.step === 'any') {
      return 'any';
    }
    const val = Number(this.step);
    return Number.isFinite(val) && val > 0 ? val : 1;
  }

  #isFineStep(): boolean {
    const step = this.#stepVal();
    if (step === 'any') {
      return true;
    }
    const span = this.#maxNum() - this.#minNum();
    return span > 0 && Math.floor(span / step + 1e-9) > MAX_TICK_INTERVALS;
  }

  #ensureControl(): HTMLInputElement {
    if (this.#control) {
      return this.#control;
    }
    const { wrapper, control, ticksLayer, thumb } = ensureSliderLayers(this.#root);
    control.addEventListener('pointerdown', this.#handlePointerDown);
    control.addEventListener('pointermove', this.#handlePointerMove);
    control.addEventListener('pointerup', this.#handlePointerEnd);
    control.addEventListener('pointercancel', this.#handlePointerEnd);
    control.addEventListener('blur', this.#handlePointerEnd);
    control.addEventListener('input', this.#handleInput);
    control.addEventListener('change', this.#handleChange);
    wrapper.addEventListener('animationend', this.#handleAnimationEnd);

    this.#wrapper = wrapper;
    this.#control = control;
    this.#ticksLayer = ticksLayer;
    this.#thumb = thumb;
    return control;
  }

  #syncControl(control: HTMLInputElement): void {
    control.type = 'range';
    control.min = this.min;
    control.max = this.max;
    control.step = this.step;
    const disabled = this.isEffectivelyDisabled();
    control.disabled = disabled;
    this.#wrapper?.classList.toggle('is-disabled', disabled);
    if (!this.#dirty) {
      control.value = this.defaultValue;
    }
    this.#syncVisual(control, { animate: false, prevValue: this.#lastValue });
  }

  #syncVisual(
    control: HTMLInputElement,
    options: { animate: boolean; prevValue: number | null },
  ): void {
    const min = this.#minNum();
    const max = this.#maxNum();
    const current = Number(control.value);
    const pct =
      max > min && Number.isFinite(current) ? Math.min(1, Math.max(0, (current - min) / (max - min))) : 0;
    const target = this.#wrapper ?? control;
    target.style.setProperty('--_p', String(pct));
    this.#syncTicks();
    this.#syncTickFill(current);
    if (options.animate && this.#mounted && !this.#suppressMotion && Number.isFinite(current)) {
      this.#triggerLean(options.prevValue, current);
    }
    this.#lastValue = Number.isFinite(current) ? current : null;
  }

  #syncTicks(): void {
    if (!this.#ticksLayer) {
      return;
    }
    const min = this.#minNum();
    const max = this.#maxNum();
    const step = this.#stepVal();
    const key = `${this.ticks}|${min}|${max}|${step}`;
    if (key === this.#ticksKey) {
      return;
    }
    this.#ticksKey = key;

    if (
      !this.ticks ||
      step === 'any' ||
      !(max > min) ||
      Math.floor((max - min) / step + 1e-9) > MAX_TICK_INTERVALS
    ) {
      this.#ticksLayer.replaceChildren();
      this.#ticksLayer.hidden = true;
      this.#tickNodes = [];
      return;
    }

    const nodes: TickEntry[] = [];
    const fragment = document.createDocumentFragment();
    for (let i = 0; ; i += 1) {
      const value = min + i * step;
      if (value > max + 1e-9) {
        break;
      }
      const dot = document.createElement('span');
      dot.className = 'tick';
      dot.style.setProperty('--_tp', String((value - min) / (max - min)));
      fragment.append(dot);
      nodes.push({ el: dot, value });
    }
    this.#ticksLayer.replaceChildren(fragment);
    this.#ticksLayer.hidden = false;
    this.#tickNodes = nodes;
  }

  #syncTickFill(current: number): void {
    for (const tick of this.#tickNodes) {
      tick.el.classList.toggle('is-filled', tick.value <= current + 1e-9);
    }
  }

  #clearAnimations(): void {
    this.#thumb?.classList.remove('is-gliding');
    this.#wrapper?.classList.remove('is-dragging');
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

  #triggerLean(prevVal: number | null, nextVal: number): void {
    if (
      !this.#thumb ||
      !this.#wrapper ||
      prevVal === null ||
      prevVal === nextVal ||
      this.isEffectivelyDisabled() ||
      this.#isReducedMotion()
    ) {
      return;
    }
    const min = this.#minNum();
    const max = this.#maxNum();
    const dir = nextVal > prevVal ? 1 : -1;
    const physicalDir = getComputedStyle(this).direction === 'rtl' ? -dir : dir;
    const jumpRatio = max > min ? Math.min(1, Math.abs(nextVal - prevVal) / (max - min)) : 0;
    const deg = physicalDir * (5 + Math.sqrt(jumpRatio) * 6);
    this.#wrapper.style.setProperty('--_lean', `${deg.toFixed(2)}deg`);
    this.#thumb.classList.remove('is-gliding');
    void this.#thumb.offsetWidth;
    this.#thumb.classList.add('is-gliding');
  }

  #handlePointerDown = (): void => {
    this.#pointerActive = true;
    this.#pointerMoved = false;
  };

  #handlePointerMove = (): void => {
    if (this.#pointerActive) {
      this.#pointerMoved = true;
    }
  };

  #handlePointerEnd = (): void => {
    this.#pointerActive = false;
    this.#pointerMoved = false;
    this.#wrapper?.classList.remove('is-dragging');
  };

  #handleInput = (): void => {
    if (!this.#control) {
      return;
    }
    this.#dirty = true;
    const isDragMove = this.#pointerActive && this.#pointerMoved;
    const useInstantDrag = isDragMove && this.#isFineStep();
    this.#wrapper?.classList.toggle('is-dragging', useInstantDrag);
    this.#syncVisual(this.#control, {
      animate: !useInstantDrag,
      prevValue: this.#lastValue,
    });
    this.internals?.setFormValue(this.#control.value);
    this.syncValidity();
  };

  #handleChange = (): void => {
    this.dispatchChange();
  };

  #handleAnimationEnd = (event: AnimationEvent): void => {
    if (event.animationName === 'peg-slider-lean') {
      this.#thumb?.classList.remove('is-gliding');
    }
  };
}

defineElement('peg-slider', PegSlider);

declare global {
  interface HTMLElementTagNameMap {
    'peg-slider': PegSlider;
  }
}
