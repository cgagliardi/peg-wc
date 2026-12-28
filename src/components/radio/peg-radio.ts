import { createStyleSheet, defineElement } from '../../base/peg-element.ts';
import { PegCheckableElement } from '../../base/peg-checkable-element.ts';
import radioCss from './peg-radio.css';

const styles = createStyleSheet(radioCss);

function ensureRadioLayers(control: HTMLInputElement): {
  hit: HTMLSpanElement;
  circle: HTMLSpanElement;
  dot: HTMLSpanElement;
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

  let circle = hit.querySelector<HTMLSpanElement>('.circle');
  if (!circle) {
    circle = document.createElement('span');
    circle.className = 'circle';
    circle.setAttribute('part', 'circle');
    circle.setAttribute('aria-hidden', 'true');
    hit.append(circle);
  }

  if (!circle.querySelector('.fill')) {
    const fill = document.createElement('span');
    fill.className = 'fill';
    circle.prepend(fill);
  }

  let dot = circle.querySelector<HTMLSpanElement>('.dot');
  if (!dot) {
    dot = document.createElement('span');
    dot.className = 'dot';
    circle.append(dot);
  }

  return { hit, circle, dot };
}

/**
 * Form-associated radio control with cross-Shadow-DOM group coordination,
 * mutual exclusion, roving `tabindex`, arrow-key navigation, group `required`
 * validation, and seated 3D peg directional impulse feedback.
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
  #circle: HTMLSpanElement | null = null;
  #dot: HTMLSpanElement | null = null;
  #mounted = false;
  #wasChecked = false;
  #wasInvalid = false;
  #suppressMotion = false;

  constructor() {
    super(styles);
    this.addEventListener('invalid', () => {
      this.#touchedGroup = true;
      this.#syncGroupValidity(undefined, true);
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
    this.#wasChecked = this.checked;
    this.#mounted = true;
  }

  disconnectedCallback(): void {
    this.#mounted = false;
    this.#clearAnimations();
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
    if (
      oldValue !== newValue &&
      this.isConnected &&
      (name === 'name' || name === 'disabled' || name === 'required')
    ) {
      this.#syncGroup();
    }
  }

  override formDisabledCallback(disabled: boolean): void {
    super.formDisabledCallback(disabled);
    if (disabled) {
      this.#clearAnimations();
    }
    this.#syncGroup();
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

  protected override onControlCreated(control: HTMLInputElement): void {
    const { hit, circle, dot } = ensureRadioLayers(control);
    hit.addEventListener('animationend', this.#handleAnimationEnd);
    this.#circle = circle;
    this.#dot = dot;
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
    this.#wasChecked = false;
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
      let previous: PegRadio | null = null;
      if (this.isConnected && this.checked) {
        for (const member of group) {
          if (member !== this && member.checked) {
            if (!previous) {
              previous = member;
            }
            member.#setUncheckedByGroup();
          }
        }
      }

      const newlyChecked =
        this.#mounted && !this.#suppressMotion && this.isConnected && this.checked && !this.#wasChecked;
      for (const member of group) {
        if (member !== this) {
          member.#wasChecked = member.checked;
        }
      }
      this.#wasChecked = this.checked;

      if (newlyChecked) {
        this.#triggerSelectionImpulse(previous);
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

  #syncGroupValidity(existingGroup?: PegRadio[], forceBump = false): void {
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
        if (forceBump || !member.#wasInvalid) {
          member.#triggerBump();
        }
      } else {
        control.removeAttribute('aria-invalid');
        member.#circle?.classList.remove('is-bumping');
      }
      member.#wasInvalid = mark;
    }
  }

  #clearAnimations(): void {
    this.#circle?.classList.remove('is-bumping');
    this.#dot?.classList.remove('is-leaving', 'is-entering', 'is-entering-center');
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

  #triggerSelectionImpulse(previous: PegRadio | null): void {
    if (this.isEffectivelyDisabled() || this.#isReducedMotion() || !this.#circle || !this.#dot) {
      return;
    }

    this.#dot.classList.remove('is-leaving', 'is-entering', 'is-entering-center');
    void this.#dot.offsetWidth;

    if (previous && previous.#circle) {
      const prevRect = previous.#circle.getBoundingClientRect();
      const nextRect = this.#circle.getBoundingClientRect();
      const dx = nextRect.left + nextRect.width / 2 - (prevRect.left + prevRect.width / 2);
      const dy = nextRect.top + nextRect.height / 2 - (prevRect.top + prevRect.height / 2);
      const dist = Math.hypot(dx, dy);

      if (dist >= 1) {
        const ux = dx / dist;
        const uy = dy / dist;

        if (previous.#dot) {
          previous.#circle.style.setProperty('--_ox', `${(ux * 3.5).toFixed(2)}px`);
          previous.#circle.style.setProperty('--_oy', `${(uy * 3.5).toFixed(2)}px`);
          previous.#dot.classList.remove('is-leaving', 'is-entering', 'is-entering-center');
          void previous.#dot.offsetWidth;
          previous.#dot.classList.add('is-leaving');
        }

        this.#circle.style.setProperty('--_ix', `${(-ux * 5).toFixed(2)}px`);
        this.#circle.style.setProperty('--_iy', `${(-uy * 5).toFixed(2)}px`);
        this.#dot.classList.add('is-entering');
        return;
      }
    }

    this.#dot.classList.add('is-entering-center');
  }

  #triggerBump(): void {
    if (!this.#circle || this.isEffectivelyDisabled() || this.#isReducedMotion()) {
      return;
    }
    // Force reflow so repeated invalid submits cleanly restart the bump animation.
    this.#circle.classList.remove('is-bumping');
    void this.#circle.offsetWidth;
    this.#circle.classList.add('is-bumping');
  }

  #handleAnimationEnd = (event: AnimationEvent): void => {
    if (event.animationName === 'peg-bump') {
      this.#circle?.classList.remove('is-bumping');
    } else if (
      event.animationName === 'peg-impulse-out' ||
      event.animationName === 'peg-impulse-in' ||
      event.animationName === 'peg-seat-rise'
    ) {
      this.#dot?.classList.remove('is-leaving', 'is-entering', 'is-entering-center');
    }
  };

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
