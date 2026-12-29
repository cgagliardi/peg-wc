import { createEl, createStyleSheet, defineElement } from '../../base/peg-element.ts';
import { PegCheckableElement } from '../../base/peg-checkable-element.ts';
import toggleCss from './peg-toggle.css';

const styles = createStyleSheet(toggleCss);

function ensureToggleLayers(control: HTMLInputElement): {
  hit: HTMLSpanElement;
  track: HTMLSpanElement;
  thumb: HTMLSpanElement;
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

  let track = hit.querySelector<HTMLSpanElement>('.track');
  if (!track) {
    track = createEl('span', { class: 'track', part: 'track', 'aria-hidden': 'true' });
    hit.append(track);
  }

  if (!track.querySelector('.fill')) {
    track.prepend(createEl('span', { class: 'fill' }));
  }

  let thumb = track.querySelector<HTMLSpanElement>('.thumb');
  if (!thumb) {
    thumb = createEl('span', { class: 'thumb', part: 'thumb' });
    track.append(thumb);
  }

  return { hit, track, thumb };
}

/**
 * Form-associated binary switch (`role="switch"`) wrapping a native checkbox
 * with a circle-to-pill glide thumb, GPU origin flood, and recessed track.
 * Uses `role="switch"` + `appearance: none` because `<input type="checkbox" switch>`
 * is not yet available across all baseline browsers.
 */
export class PegToggle extends PegCheckableElement {
  static observedAttributes = [
    'name',
    'value',
    'checked',
    'disabled',
    'required',
    'aria-label',
    'aria-labelledby',
    'aria-describedby',
  ] as const;

  protected readonly inputType = 'checkbox';
  protected override readonly controlRole = 'switch';

  #track: HTMLSpanElement | null = null;
  #thumb: HTMLSpanElement | null = null;
  #mounted = false;
  #wasChecked = false;
  #suppressMotion = false;

  constructor() {
    super(styles);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#wasChecked = this.checked;
    this.#mounted = true;
  }

  /** Clears transient animation state when detached. */
  disconnectedCallback(): void {
    this.#mounted = false;
    this.#clearAnimations();
  }

  override formDisabledCallback(disabled: boolean): void {
    super.formDisabledCallback(disabled);
    if (disabled) {
      this.#clearAnimations();
    }
  }

  override formResetCallback(): void {
    this.#suppressMotion = true;
    try {
      this.#clearAnimations();
      super.formResetCallback();
      this.#wasChecked = this.checked;
    } finally {
      this.#suppressMotion = false;
    }
  }

  protected override getBumpTarget(): HTMLElement | null {
    return this.#track;
  }

  protected override onControlCreated(control: HTMLInputElement): void {
    const { hit, track, thumb } = ensureToggleLayers(control);
    hit.addEventListener('animationend', this.#handleAnimationEnd);
    this.#track = track;
    this.#thumb = thumb;
  }

  protected override onCheckedChanged(): void {
    super.onCheckedChanged();
    const checked = this.checked;
    if (checked === this.#wasChecked) {
      return;
    }
    this.#wasChecked = checked;
    if (!this.#mounted || this.#suppressMotion) {
      return;
    }
    this.#triggerGlide();
  }

  #clearAnimations(): void {
    this.#thumb?.classList.remove('is-gliding');
  }

  #triggerGlide(): void {
    if (!this.#thumb || this.isEffectivelyDisabled() || this.isReducedMotion()) {
      return;
    }
    this.#thumb.classList.remove('is-gliding');
    void this.#thumb.offsetWidth;
    this.#thumb.classList.add('is-gliding');
  }

  #handleAnimationEnd = (event: AnimationEvent): void => {
    if (event.animationName === 'peg-glide-stretch') {
      this.#thumb?.classList.remove('is-gliding');
    }
  };
}

defineElement('peg-toggle', PegToggle);

declare global {
  interface HTMLElementTagNameMap {
    'peg-toggle': PegToggle;
  }
}
