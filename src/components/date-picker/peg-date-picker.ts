import { createStyleSheet, defineElement } from '../../base/peg-element.ts';
import type { FormControlElement } from '../../base/peg-form-element.ts';
import {
  clearActivePopover,
  getHostTransitionMs,
  hideTopLayerPopover,
  isHostReducedMotion,
  popoverStyles,
  positionAnchoredPopover,
  registerActivePopover,
  showTopLayerPopover,
  supportsPopover,
} from '../../base/peg-popover.ts';
import { PegTextFieldElement, textFieldStyles } from '../../base/peg-text-field.ts';
import { validateDatePickerAttributes } from '../../base/validators.ts';
import {
  type DateMaskMeta,
  type PlainDate,
  addDays,
  addMonths,
  comparePlainDates,
  dayOfWeek,
  daysInMonth,
  formatAriaDate,
  formatDateForMask,
  formatMaskedInput,
  getDateMaskMeta,
  getFirstDayOfWeek,
  getMonthNames,
  getWeekdayNames,
  isSameDate,
  parseFlexibleDate,
  parseIsoDate,
  parseStrictMaskDate,
  resolveLocale,
  toIsoDate,
  todayPlainDate,
} from './date-utils.ts';
import datePickerCss from './peg-date-picker.css';

const styles = createStyleSheet(datePickerCss);

const SVG_NS = 'http://www.w3.org/2000/svg';
const connectedPickers = new Set<PegDatePicker>();
let langObserver: MutationObserver | null = null;

function ensureLangObserver(picker: PegDatePicker): void {
  connectedPickers.add(picker);
  if (
    !langObserver &&
    typeof MutationObserver !== 'undefined' &&
    typeof document !== 'undefined'
  ) {
    langObserver = new MutationObserver(() => {
      for (const instance of connectedPickers) {
        instance.refreshLocale();
      }
    });
    langObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['lang'],
    });
  }
}

function removeLangObserver(picker: PegDatePicker): void {
  connectedPickers.delete(picker);
  if (connectedPickers.size === 0 && langObserver) {
    langObserver.disconnect();
    langObserver = null;
  }
}

function createSvg(
  children: ReadonlyArray<readonly [string, Record<string, string>]>,
  strokeWidth = '1.9',
): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', strokeWidth);
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  for (const [tag, attrs] of children) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [key, val] of Object.entries(attrs)) {
      el.setAttribute(key, val);
    }
    svg.append(el);
  }
  return svg;
}

const createCalendarIcon = (): SVGSVGElement =>
  createSvg([
    ['rect', { x: '3', y: '4', width: '18', height: '18', rx: '3' }],
    ['line', { x1: '16', y1: '2', x2: '16', y2: '6' }],
    ['line', { x1: '8', y1: '2', x2: '8', y2: '6' }],
    ['line', { x1: '3', y1: '10', x2: '21', y2: '10' }],
  ]);

const createClearIcon = (): SVGSVGElement =>
  createSvg(
    [
      ['line', { x1: '18', y1: '6', x2: '6', y2: '18' }],
      ['line', { x1: '6', y1: '6', x2: '18', y2: '18' }],
    ],
    '2.2',
  );

const createChevronIcon = (points: string): SVGSVGElement =>
  createSvg([['polyline', { points }]], '2.1');

function getCurrentLocale(): string {
  const docLang =
    typeof document !== 'undefined' ? (document.documentElement.getAttribute('lang') ?? '') : '';
  const navLang = typeof navigator !== 'undefined' ? (navigator.language ?? 'en-US') : 'en-US';
  return resolveLocale(docLang, navLang);
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex="0"]'),
  ).filter((el) => el.offsetParent !== null);
}

function copyNativeValidityFlags(state: ValidityState): ValidityStateFlags {
  const flags: ValidityStateFlags = {};
  if (state.valueMissing) flags.valueMissing = true;
  if (state.rangeUnderflow) flags.rangeUnderflow = true;
  if (state.rangeOverflow) flags.rangeOverflow = true;
  if (state.badInput) flags.badInput = true;
  if (state.customError) flags.customError = true;
  return flags;
}

type CalendarViewMode = 'days' | 'months' | 'years';

/**
 * Form-associated localized single-date picker with smart mask typing,
 * paste normalization, inline clear, and an anchored calendar popover.
 * Uses `<html lang>` + `navigator.language` via `Intl.DateTimeFormat`.
 */
export class PegDatePicker extends PegTextFieldElement<HTMLInputElement> {
  static observedAttributes = [
    'name',
    'value',
    'min',
    'max',
    'disabled',
    'readonly',
    'required',
    'autocomplete',
    'aria-label',
  ] as const;

  readonly #root: ShadowRoot;
  #field: HTMLDivElement | null = null;
  #control: HTMLInputElement | null = null;
  #clearBtn: HTMLButtonElement | null = null;
  #toggleBtn: HTMLButtonElement | null = null;
  #popover: HTMLDivElement | null = null;
  #header: HTMLDivElement | null = null;
  #viewport: HTMLDivElement | null = null;
  #todayBtn: HTMLButtonElement | null = null;
  #nativeDate: HTMLInputElement | null = null;

  #locale: string;
  #meta: DateMaskMeta;
  #value: PlainDate | null = null;
  #dirty = false;
  #hasBadInput = false;
  #wasInvalid = false;
  #suppressInvalidWhileTyping = false;
  #customValidityMessage = '';
  #isOpen = false;
  #suppressAutoOpen = false;
  #closeTimer: number | null = null;
  #scrollAttachFrame: number | null = null;
  #globalListenersAttached = false;

  #viewMode: CalendarViewMode = 'days';
  #viewYear = 0;
  #viewMonth = 1;
  #focusedDay: PlainDate;

  readonly #closeFromRegistry = (): void => {
    this.#closePopover({ restoreFocus: false });
  };

  constructor() {
    super();
    this.#root = this.attachShadowRoot([textFieldStyles, popoverStyles, styles]);
    this.#locale = getCurrentLocale();
    this.#meta = getDateMaskMeta(this.#locale);
    const today = todayPlainDate();
    this.#viewYear = today.year;
    this.#viewMonth = today.month;
    this.#focusedDay = today;
    this.addEventListener('click', this.#handleHostClick);
    this.addEventListener('invalid', () => {
      this.#suppressInvalidWhileTyping = false;
      this.syncValidity();
    });
  }

  /** Selected date as ISO `YYYY-MM-DD`, or `''` when unset/incomplete. */
  get value(): string {
    return toIsoDate(this.#value);
  }

  set value(value: string) {
    this.#dirty = true;
    const parsed = parseIsoDate(value);
    this.#value = parsed;
    this.#hasBadInput = false;
    this.#ensureDom();
    if (this.#control) {
      this.#control.value = parsed ? formatDateForMask(parsed, this.#meta) : '';
    }
    if (parsed) {
      this.#viewYear = parsed.year;
      this.#viewMonth = parsed.month;
      this.#focusedDay = parsed;
    }
    this.#syncNativeAndActions();
    this.syncValidity();
    if (this.#isOpen) {
      this.#renderCalendar('none');
    }
  }

  /** Initial value reflected from the `value` attribute, restored on form reset. */
  get defaultValue(): string {
    return this.getAttribute('value') ?? '';
  }

  set defaultValue(value: string) {
    this.setAttribute('value', value);
  }

  /** Minimum selectable ISO date (`YYYY-MM-DD`). */
  get min(): string {
    return this.getAttribute('min') ?? '';
  }

  set min(value: string) {
    if (value) {
      this.setAttribute('min', value);
    } else {
      this.removeAttribute('min');
    }
  }

  /** Maximum selectable ISO date (`YYYY-MM-DD`). */
  get max(): string {
    return this.getAttribute('max') ?? '';
  }

  set max(value: string) {
    if (value) {
      this.setAttribute('max', value);
    } else {
      this.removeAttribute('max');
    }
  }

  /** Whether the control is read-only. */
  get readOnly(): boolean {
    return this.hasAttribute('readonly');
  }

  set readOnly(value: boolean) {
    this.reflectBooleanAttr('readonly', value);
  }

  /** Browser autocomplete hint forwarded to the internal text input. */
  get autocomplete(): string {
    return this.getAttribute('autocomplete') ?? '';
  }

  set autocomplete(value: string) {
    this.setAttribute('autocomplete', value);
  }

  /** Re-reads `<html lang>` and updates placeholder, formatted text, and open calendar labels. */
  refreshLocale(): void {
    const nextLocale = getCurrentLocale();
    if (nextLocale === this.#locale) {
      return;
    }
    this.#locale = nextLocale;
    this.#meta = getDateMaskMeta(this.#locale);
    if (this.#control) {
      this.#control.placeholder = this.#meta.template;
      if (this.#value) {
        this.#control.value = formatDateForMask(this.#value, this.#meta);
      } else if (this.#control.value.trim()) {
        const reparsed = parseFlexibleDate(this.#control.value, this.#meta.partOrder);
        if (reparsed) {
          this.#value = reparsed;
          this.#hasBadInput = false;
          this.#control.value = formatDateForMask(reparsed, this.#meta);
        }
      }
    }
    this.#syncNativeAndActions();
    if (this.#isOpen) {
      this.#renderCalendar('none');
      this.#positionPopover();
    }
  }

  override reportValidity(): boolean {
    this.#suppressInvalidWhileTyping = false;
    return super.reportValidity();
  }

  override setCustomValidity(message: string): void {
    this.#customValidityMessage = message;
    this.#nativeDate?.setCustomValidity(message);
    this.syncValidity();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    ensureLangObserver(this);
    this.refreshLocale();
    this.#ensureDom();
    this.#syncAttributes();
    if (!this.#dirty) {
      const initial = parseIsoDate(this.getAttribute('value'));
      this.#value = initial;
      if (this.#control) {
        this.#control.value = initial ? formatDateForMask(initial, this.#meta) : '';
      }
      if (initial) {
        this.#viewYear = initial.year;
        this.#viewMonth = initial.month;
        this.#focusedDay = initial;
      }
    }
    this.#syncNativeAndActions();
    this.#syncLabels();
    this.syncValidity();
    queueMicrotask(() => {
      if (this.isConnected && this.#control) {
        this.#syncLabels();
      }
    });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    removeLangObserver(this);
    this.#detachGlobalListeners();
    if (this.#closeTimer !== null) {
      window.clearTimeout(this.#closeTimer);
      this.#closeTimer = null;
    }
    if (this.#isOpen) {
      this.#isOpen = false;
      if (this.#popover) {
        hideTopLayerPopover(this.#popover);
      }
    }
    clearActivePopover(this.#closeFromRegistry);
    this.#field?.classList.remove('is-open');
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
    this.#ensureDom();
    if (name === 'value' && !this.#dirty) {
      const parsed = parseIsoDate(newValue);
      this.#value = parsed;
      this.#hasBadInput = false;
      if (this.#control) {
        this.#control.value = parsed ? formatDateForMask(parsed, this.#meta) : '';
      }
      if (parsed) {
        this.#viewYear = parsed.year;
        this.#viewMonth = parsed.month;
        this.#focusedDay = parsed;
      }
    }
    this.#syncAttributes();
    this.#syncNativeAndActions();
    if ((this.isEffectivelyDisabled() || this.readOnly) && this.#isOpen) {
      this.#closePopover({ restoreFocus: false });
    }
    if (this.#isOpen && (name === 'min' || name === 'max')) {
      this.#renderCalendar('none');
    }
    this.syncValidity();
    if (name === 'aria-label') {
      this.#syncLabels();
    }
  }

  override formDisabledCallback(disabled: boolean): void {
    super.formDisabledCallback(disabled);
    this.#syncNativeAndActions();
    if (this.isEffectivelyDisabled() && this.#isOpen) {
      this.#closePopover({ restoreFocus: false });
    }
  }

  /** Restores the initial `value` attribute on `<form>` reset. */
  formResetCallback(): void {
    this.#dirty = false;
    this.#hasBadInput = false;
    this.#suppressInvalidWhileTyping = false;
    const initial = parseIsoDate(this.getAttribute('value'));
    this.#value = initial;
    if (this.#control) {
      this.#control.value = initial ? formatDateForMask(initial, this.#meta) : '';
    }
    if (initial) {
      this.#viewYear = initial.year;
      this.#viewMonth = initial.month;
      this.#focusedDay = initial;
    }
    this.resetTouched();
    this.#syncNativeAndActions();
    this.syncValidity();
    if (this.#isOpen) {
      this.#closePopover({ restoreFocus: false });
    }
  }

  /** Restores a previously saved value on session/autofill restore. */
  formStateRestoreCallback(state: string | File | FormData | null): void {
    if (typeof state === 'string') {
      this.value = state;
    }
  }

  protected override validateAttributes(): string | null {
    return validateDatePickerAttributes({
      min: this.getAttribute('min'),
      max: this.getAttribute('max'),
    });
  }

  protected override getFormControl(): FormControlElement | null {
    return this.#nativeDate;
  }

  protected override getValidityAnchor(): HTMLElement | null {
    return this.#control;
  }

  protected override syncValidity(): void {
    if (!this.#nativeDate || !this.#control) {
      return;
    }
    this.#nativeDate.disabled = this.isEffectivelyDisabled();
    this.#nativeDate.required = this.required;
    this.syncOptionalAttr(this.#nativeDate, 'min', parseIsoDate(this.min) ? this.min.trim() : null);
    this.syncOptionalAttr(this.#nativeDate, 'max', parseIsoDate(this.max) ? this.max.trim() : null);
    this.#nativeDate.value = toIsoDate(this.#value);

    const disabled = this.isEffectivelyDisabled();
    const hasBad = !disabled && this.#hasBadInput;

    if (hasBad && !this.#customValidityMessage) {
      this.#nativeDate.setCustomValidity(`Enter a valid date (${this.#meta.template}).`);
    } else {
      this.#nativeDate.setCustomValidity(this.#customValidityMessage);
    }

    const isValid = disabled || (!hasBad && this.#nativeDate.validity.valid);
    if (this.internals) {
      if (isValid) {
        this.internals.setValidity({});
      } else {
        const flags = copyNativeValidityFlags(this.#nativeDate.validity);
        if (hasBad) {
          flags.badInput = true;
          delete flags.customError;
        }
        const message = this.#nativeDate.validationMessage || 'Please enter a valid date.';
        this.internals.setValidity(flags, message, this.#control);
      }
    }

    const showInvalid =
      !disabled && !isValid && this.#isTouchedOrSubmitted() && !this.#suppressInvalidWhileTyping;
    this.#control.classList.toggle('is-invalid', showInvalid);
    this.#field?.classList.toggle('is-invalid', showInvalid);
    if (showInvalid) {
      this.#control.setAttribute('aria-invalid', 'true');
    } else {
      this.#control.removeAttribute('aria-invalid');
    }
    if (showInvalid && !this.#wasInvalid) {
      this.#triggerBump();
    }
    this.#wasInvalid = showInvalid;
  }

  #touchedLocally = false;

  protected override markTouched(): void {
    this.#touchedLocally = true;
    super.markTouched();
  }

  protected override resetTouched(): void {
    this.#touchedLocally = false;
    super.resetTouched();
  }

  #isTouchedOrSubmitted(): boolean {
    return this.#touchedLocally;
  }

  #triggerBump(): void {
    if (!this.#field || this.isEffectivelyDisabled() || isHostReducedMotion(this)) {
      return;
    }
    this.#field.classList.remove('is-bumping');
    void this.#field.offsetWidth;
    this.#field.classList.add('is-bumping');
  }

  #ensureDom(): void {
    if (this.#control) {
      return;
    }

    const existingControl = this.#root.querySelector<HTMLElement>('[part="control"]');
    const control =
      existingControl instanceof HTMLInputElement
        ? existingControl
        : document.createElement('input');
    control.type = 'text';
    control.id = control.id || 'control';
    control.classList.add('control');
    control.setAttribute('part', 'control');
    control.inputMode = 'numeric';
    control.size = 10;
    control.setAttribute('autocomplete', this.autocomplete || 'off');
    control.spellcheck = false;
    control.placeholder = this.#meta.template;
    control.setAttribute('role', 'combobox');
    control.setAttribute('aria-haspopup', 'dialog');
    control.setAttribute('aria-expanded', 'false');
    control.setAttribute('aria-controls', 'popover');

    const field = this.bindFieldControl(this.#root, control);

    const actions = document.createElement('div');
    actions.className = 'actions';

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'icon-btn is-clear';
    clearBtn.setAttribute('part', 'clear');
    clearBtn.tabIndex = -1;
    clearBtn.setAttribute('aria-label', 'Clear date');
    clearBtn.append(createClearIcon());

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'icon-btn';
    toggleBtn.setAttribute('part', 'toggle');
    toggleBtn.tabIndex = -1;
    toggleBtn.setAttribute('aria-label', 'Toggle calendar');
    toggleBtn.setAttribute('aria-expanded', 'false');
    toggleBtn.append(createCalendarIcon());

    actions.append(clearBtn, toggleBtn);
    field.append(actions);

    const popover = document.createElement('div');
    popover.id = 'popover';
    popover.className = 'popover peg-popover';
    popover.setAttribute('part', 'popover');
    popover.setAttribute('role', 'dialog');
    popover.setAttribute('aria-label', 'Choose date');
    if (supportsPopover) {
      popover.setAttribute('popover', 'manual');
    }

    const cal = document.createElement('div');
    cal.className = 'cal';
    cal.setAttribute('part', 'calendar');

    const header = document.createElement('div');
    header.className = 'cal-header';

    const viewport = document.createElement('div');
    viewport.className = 'viewport';

    cal.append(header, viewport);

    const footer = document.createElement('div');
    footer.className = 'footer';

    const todayBtn = document.createElement('button');
    todayBtn.type = 'button';
    todayBtn.className = 'foot-btn';
    todayBtn.textContent = 'Today';
    todayBtn.addEventListener('click', () => {
      const today = todayPlainDate();
      if (!this.#isDateOutOfBounds(today)) {
        this.#commitDate(today, { close: true, restoreFocus: true, emitEvents: true });
      }
    });
    footer.append(todayBtn);

    popover.append(cal, footer);

    const nativeDate = document.createElement('input');
    nativeDate.type = 'date';
    nativeDate.className = 'native-date';
    nativeDate.hidden = true;
    nativeDate.tabIndex = -1;
    nativeDate.setAttribute('aria-hidden', 'true');

    this.#root.append(popover, nativeDate);

    control.addEventListener('focus', this.#handleControlFocus);
    control.addEventListener('click', this.#handleControlClick);
    control.addEventListener('blur', this.#handleControlBlur);
    control.addEventListener('paste', this.#handleControlPaste);
    control.addEventListener('keydown', this.#handleControlKeyDown);
    control.addEventListener('input', this.#handleControlInput);
    clearBtn.addEventListener('click', this.#handleClearClick);
    toggleBtn.addEventListener('click', this.#handleToggleClick);
    popover.addEventListener('keydown', this.#handlePopoverKeyDown);

    this.#field = field;
    this.#control = control;
    this.#clearBtn = clearBtn;
    this.#toggleBtn = toggleBtn;
    this.#popover = popover;
    this.#header = header;
    this.#viewport = viewport;
    this.#todayBtn = todayBtn;
    this.#nativeDate = nativeDate;
  }

  #syncAttributes(): void {
    if (!this.#control) {
      return;
    }
    this.#control.placeholder = this.#meta.template;
    this.#control.setAttribute('autocomplete', this.autocomplete || 'off');
    this.#control.readOnly = this.readOnly;
    this.#control.disabled = this.isEffectivelyDisabled();
    this.#control.required = this.required;
  }

  #syncLabels(): void {
    if (this.#control) {
      this.syncAccessibleName(this.#root, this.#control);
    }
  }

  #syncNativeAndActions(): void {
    const disabled = this.isEffectivelyDisabled();
    const readOnly = this.readOnly;
    if (this.#control) {
      this.#control.disabled = disabled;
      this.#control.readOnly = readOnly;
    }
    if (this.#clearBtn) {
      const hasText = (this.#control?.value.length ?? 0) > 0;
      const hideClear = !hasText || disabled || readOnly;
      this.#clearBtn.disabled = hideClear;
      this.#clearBtn.classList.toggle('is-hidden', hideClear);
      if (hideClear) {
        this.#clearBtn.setAttribute('aria-hidden', 'true');
      } else {
        this.#clearBtn.removeAttribute('aria-hidden');
      }
    }
    if (this.#toggleBtn) {
      this.#toggleBtn.disabled = disabled || readOnly;
    }
    if (this.#todayBtn) {
      this.#todayBtn.disabled = this.#isDateOutOfBounds(todayPlainDate());
    }
    this.syncFieldState(readOnly);
    this.internals?.setFormValue(toIsoDate(this.#value));
  }

  #isDateOutOfBounds(date: PlainDate): boolean {
    const minDate = parseIsoDate(this.min);
    const maxDate = parseIsoDate(this.max);
    if (minDate && comparePlainDates(date, minDate) < 0) {
      return true;
    }
    if (maxDate && comparePlainDates(date, maxDate) > 0) {
      return true;
    }
    return false;
  }

  #clampToBounds(date: PlainDate): PlainDate {
    const minDate = parseIsoDate(this.min);
    const maxDate = parseIsoDate(this.max);
    if (minDate && comparePlainDates(date, minDate) < 0) {
      return minDate;
    }
    if (maxDate && comparePlainDates(date, maxDate) > 0) {
      return maxDate;
    }
    return date;
  }

  #focusInput({ suppressOpen }: { suppressOpen: boolean }): void {
    if (!this.#control) {
      return;
    }
    if (suppressOpen) {
      this.#suppressAutoOpen = true;
    }
    this.#control.focus();
    if (suppressOpen) {
      requestAnimationFrame(() => {
        this.#suppressAutoOpen = false;
      });
    }
  }

  #focusCalendarGrid(): void {
    if (!this.#popover) {
      return;
    }
    const target =
      this.#popover.querySelector<HTMLButtonElement>('.day.is-selected:not(:disabled)') ??
      this.#popover.querySelector<HTMLButtonElement>('.day[tabindex="0"]:not(:disabled)') ??
      this.#popover.querySelector<HTMLButtonElement>('.day:not(:disabled)');
    target?.focus({ preventScroll: true });
  }

  #commitDate(
    nextDate: PlainDate | null,
    options: { close: boolean; restoreFocus: boolean; emitEvents: boolean },
  ): void {
    const prevIso = toIsoDate(this.#value);
    const nextIso = toIsoDate(nextDate);
    this.#dirty = true;
    this.#value = nextDate;
    this.#hasBadInput = false;

    if (this.#control) {
      this.#control.value = nextDate ? formatDateForMask(nextDate, this.#meta) : '';
    }
    if (nextDate) {
      this.#viewYear = nextDate.year;
      this.#viewMonth = nextDate.month;
      this.#focusedDay = nextDate;
    }

    this.#syncNativeAndActions();
    if (options.emitEvents) {
      this.markTouched();
    }
    this.syncValidity();

    if (options.emitEvents && prevIso !== nextIso) {
      this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      this.dispatchChange();
    }

    if (options.close) {
      this.#closePopover({ restoreFocus: options.restoreFocus });
    } else if (this.#isOpen) {
      this.#renderCalendar('none');
    }
  }

  #syncValueFromText(): void {
    if (!this.#control) {
      return;
    }
    const raw = this.#control.value.trim();
    const prevIso = toIsoDate(this.#value);

    if (raw === '') {
      this.#value = null;
      this.#hasBadInput = false;
      this.#dirty = true;
      this.#syncNativeAndActions();
      this.syncValidity();
      if (prevIso !== '') {
        this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        this.dispatchChange();
      }
      if (this.#isOpen) {
        this.#renderCalendar('none');
      }
      return;
    }

    const parsed =
      parseStrictMaskDate(raw, this.#meta) ??
      (raw.length >= 6 && /\D/.test(raw) ? parseFlexibleDate(raw, this.#meta.partOrder) : null);

    if (parsed) {
      const changed = !isSameDate(parsed, this.#value);
      this.#dirty = true;
      this.#value = parsed;
      this.#hasBadInput = false;
      this.#viewYear = parsed.year;
      this.#viewMonth = parsed.month;
      this.#focusedDay = parsed;
      this.#syncNativeAndActions();
      this.syncValidity();
      if (changed) {
        this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        this.dispatchChange();
        if (this.#isOpen) {
          this.#viewMode = 'days';
          this.#renderCalendar('none');
        }
      }
    } else {
      const hadValue = this.#value !== null;
      this.#dirty = true;
      this.#value = null;
      this.#hasBadInput = true;
      this.#syncNativeAndActions();
      this.syncValidity();
      if (hadValue) {
        this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        this.dispatchChange();
        if (this.#isOpen) {
          this.#renderCalendar('none');
        }
      }
    }
  }

  #positionPopover(): void {
    if (!this.#field || !this.#popover) {
      return;
    }
    const placement = positionAnchoredPopover(this.#field, this.#popover, this, {
      gap: 6,
      minSpaceBelow: 320,
      matchAnchorWidth: false,
    });
    this.#field.dataset.placement = placement;
  }

  #openPopover({ focusGrid }: { focusGrid: boolean }): void {
    if (
      this.isEffectivelyDisabled() ||
      this.readOnly ||
      this.#isOpen ||
      !this.#field ||
      !this.#popover ||
      !this.#control ||
      !this.#toggleBtn
    ) {
      return;
    }

    registerActivePopover(this.#closeFromRegistry);

    if (this.#closeTimer !== null) {
      window.clearTimeout(this.#closeTimer);
      this.#closeTimer = null;
    }
    this.#popover.classList.remove('is-closing');
    this.#viewMode = 'days';

    if (this.#value) {
      this.#viewYear = this.#value.year;
      this.#viewMonth = this.#value.month;
      this.#focusedDay = this.#value;
    } else {
      const target = this.#clampToBounds(todayPlainDate());
      this.#viewYear = target.year;
      this.#viewMonth = target.month;
      this.#focusedDay = target;
    }

    this.#renderCalendar('none');
    showTopLayerPopover(this.#popover);
    this.#isOpen = true;
    this.#positionPopover();
    void this.#popover.offsetWidth;
    this.#field.classList.add('is-open');
    this.#popover.classList.add('is-open');
    this.#control.setAttribute('aria-expanded', 'true');
    this.#toggleBtn.setAttribute('aria-expanded', 'true');
    this.#attachGlobalListeners();

    if (focusGrid) {
      this.#focusCalendarGrid();
    }
  }

  #closePopover({ restoreFocus }: { restoreFocus: boolean }): void {
    if (!this.#isOpen || !this.#field || !this.#popover || !this.#control || !this.#toggleBtn) {
      return;
    }
    this.#isOpen = false;
    clearActivePopover(this.#closeFromRegistry);
    this.#detachGlobalListeners();
    this.#field.classList.remove('is-open');
    this.#popover.classList.remove('is-open');
    this.#control.setAttribute('aria-expanded', 'false');
    this.#toggleBtn.setAttribute('aria-expanded', 'false');

    if (isHostReducedMotion(this)) {
      hideTopLayerPopover(this.#popover);
    } else {
      this.#popover.classList.add('is-closing');
      const wait = Math.max(120, getHostTransitionMs(this) * 1.4);
      this.#closeTimer = window.setTimeout(() => {
        this.#closeTimer = null;
        if (this.#popover) {
          hideTopLayerPopover(this.#popover);
        }
      }, wait);
    }

    if (restoreFocus) {
      this.#focusInput({ suppressOpen: true });
    } else if (this.#root.activeElement !== this.#control) {
      this.handleFieldBlur();
    }
  }

  #navigatePeriod(delta: number): void {
    const anim = delta > 0 ? 'slide-next' : 'slide-prev';
    if (this.#viewMode === 'days') {
      const next = addMonths({ year: this.#viewYear, month: this.#viewMonth, day: 1 }, delta);
      this.#viewYear = next.year;
      this.#viewMonth = next.month;
    } else if (this.#viewMode === 'months') {
      this.#viewYear = Math.max(100, Math.min(9999, this.#viewYear + delta));
    } else {
      this.#viewYear = Math.max(100, Math.min(9999, this.#viewYear + delta * 12));
    }
    this.#renderCalendar(anim);
  }

  #attachGlidePill(container: HTMLElement, itemSelector: string): void {
    const pill = document.createElement('span');
    pill.className = 'glide-pill';
    pill.setAttribute('aria-hidden', 'true');
    container.prepend(pill);
    let hasPositioned = false;

    const moveTo = (target: HTMLElement | null) => {
      if (
        !target ||
        target.classList.contains('is-selected') ||
        (target instanceof HTMLButtonElement && target.disabled)
      ) {
        pill.classList.remove('is-visible');
        return;
      }
      if (!hasPositioned || isHostReducedMotion(this)) {
        pill.classList.add('is-instant');
      }
      pill.style.width = `${target.offsetWidth}px`;
      pill.style.height = `${target.offsetHeight}px`;
      pill.style.transform = `translate(${target.offsetLeft}px, ${target.offsetTop}px)`;
      if (!hasPositioned) {
        void pill.offsetWidth;
        pill.classList.remove('is-instant');
        hasPositioned = true;
      }
      pill.classList.add('is-visible');
    };

    container.addEventListener('pointerover', (event) => {
      const target = (event.target as Element | null)?.closest<HTMLElement>(itemSelector) ?? null;
      if (target && container.contains(target)) {
        moveTo(target);
      }
    });
    container.addEventListener('pointerleave', () => {
      pill.classList.remove('is-visible');
    });
    container.addEventListener('focusin', (event) => {
      const target = (event.target as Element | null)?.closest<HTMLElement>(itemSelector) ?? null;
      if (target && container.contains(target)) {
        moveTo(target);
      }
    });
    container.addEventListener('focusout', () => {
      queueMicrotask(() => {
        if (!container.contains(this.#root.activeElement)) {
          pill.classList.remove('is-visible');
        }
      });
    });
  }

  #renderCalendar(anim: 'none' | 'slide-next' | 'slide-prev' | 'zoom-in', focusDate?: PlainDate): void {
    if (!this.#header || !this.#viewport) {
      return;
    }

    const locale = this.#locale;
    const monthsLong = getMonthNames(locale, 'long');
    const monthsShort = getMonthNames(locale, 'short');
    const firstDay = getFirstDayOfWeek(locale);
    const weekdays = getWeekdayNames(locale, firstDay);
    const today = todayPlainDate();

    this.#header.replaceChildren();

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'nav-btn';
    prevBtn.setAttribute('aria-label', 'Previous');
    prevBtn.append(createChevronIcon('15 18 9 12 15 6'));
    prevBtn.addEventListener('click', () => this.#navigatePeriod(-1));

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'nav-btn';
    nextBtn.setAttribute('aria-label', 'Next');
    nextBtn.append(createChevronIcon('9 18 15 12 9 6'));
    nextBtn.addEventListener('click', () => this.#navigatePeriod(1));

    const triggers = document.createElement('div');
    triggers.className = 'text-triggers';

    const monthBtn = document.createElement('button');
    monthBtn.type = 'button';
    monthBtn.className = `text-tab${this.#viewMode === 'months' ? ' is-active' : ''}`;
    monthBtn.textContent = monthsLong[this.#viewMonth - 1] ?? '';
    monthBtn.append(createChevronIcon('6 9 12 15 18 9'));
    monthBtn.setAttribute('aria-expanded', String(this.#viewMode === 'months'));
    monthBtn.addEventListener('click', () => {
      this.#viewMode = this.#viewMode === 'months' ? 'days' : 'months';
      this.#renderCalendar('zoom-in');
    });

    const yearBtn = document.createElement('button');
    yearBtn.type = 'button';
    yearBtn.className = `text-tab${this.#viewMode === 'years' ? ' is-active' : ''}`;
    yearBtn.textContent = String(this.#viewYear);
    yearBtn.append(createChevronIcon('6 9 12 15 18 9'));
    yearBtn.setAttribute('aria-expanded', String(this.#viewMode === 'years'));
    yearBtn.addEventListener('click', () => {
      this.#viewMode = this.#viewMode === 'years' ? 'days' : 'years';
      this.#renderCalendar('zoom-in');
    });

    triggers.append(monthBtn, yearBtn);
    this.#header.append(prevBtn, triggers, nextBtn);

    this.#viewport.replaceChildren();
    const view = document.createElement('div');
    view.className = 'view';
    if (anim !== 'none' && !isHostReducedMotion(this)) {
      view.classList.add(`is-${anim}`);
    }

    if (this.#viewMode === 'days') {
      const wdRow = document.createElement('div');
      wdRow.className = 'weekdays';
      wdRow.setAttribute('aria-hidden', 'true');
      for (const wd of weekdays) {
        const cell = document.createElement('span');
        cell.className = 'weekday';
        cell.textContent = wd;
        wdRow.append(cell);
      }

      const wrap = document.createElement('div');
      wrap.className = 'grid-wrap';
      const grid = document.createElement('div');
      grid.className = 'day-grid';
      grid.setAttribute('role', 'group');
      grid.setAttribute('aria-label', `${monthsLong[this.#viewMonth - 1] ?? ''} ${this.#viewYear}`);

      const firstOfMonth = dayOfWeek(this.#viewYear, this.#viewMonth, 1);
      const leading = (firstOfMonth - firstDay + 7) % 7;
      const dim = daysInMonth(this.#viewYear, this.#viewMonth);
      const totalCells = Math.ceil((leading + dim) / 7) * 7;
      let focusTarget: HTMLButtonElement | null = null;

      for (let i = 0; i < totalCells; i += 1) {
        const d = addDays({ year: this.#viewYear, month: this.#viewMonth, day: 1 }, i - leading);
        const isOutside = d.month !== this.#viewMonth || d.year !== this.#viewYear;
        const isSelected = isSameDate(d, this.#value);
        const isToday = isSameDate(d, today);
        const isDisabled = this.#isDateOutOfBounds(d);
        const isFocused = isSameDate(d, this.#focusedDay);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'day';
        btn.textContent = String(d.day);
        btn.dataset.iso = toIsoDate(d);
        btn.setAttribute('aria-label', formatAriaDate(d, locale));
        btn.tabIndex = isFocused ? 0 : -1;
        if (isDisabled) {
          btn.disabled = true;
          btn.setAttribute('aria-disabled', 'true');
        }
        if (isOutside) {
          btn.classList.add('is-outside');
        }
        if (isSelected) {
          btn.classList.add('is-selected');
          btn.setAttribute('aria-pressed', 'true');
        }
        if (isToday) {
          btn.classList.add('is-today');
          btn.setAttribute('aria-current', 'date');
        }
        if (focusDate && isSameDate(d, focusDate)) {
          focusTarget = btn;
        } else if (!focusTarget && isFocused) {
          focusTarget = btn;
        }

        btn.addEventListener('click', () => {
          if (!isDisabled) {
            this.#commitDate(d, { close: true, restoreFocus: true, emitEvents: true });
          }
        });
        btn.addEventListener('keydown', (event) => this.#handleDayKeyDown(event, d, firstDay));
        grid.append(btn);
      }

      // Ensure at least one enabled day is tabbable if the focused day fell out of month/bounds.
      if (!grid.querySelector('.day[tabindex="0"]:not(:disabled)')) {
        const fallback = grid.querySelector<HTMLButtonElement>('.day:not(:disabled)');
        if (fallback) {
          fallback.tabIndex = 0;
          if (!focusTarget) {
            focusTarget = fallback;
          }
        }
      }

      wrap.append(grid);
      this.#attachGlidePill(wrap, '.day');
      view.append(wdRow, wrap);
      this.#viewport.append(view);

      if (focusDate && focusTarget && !focusTarget.disabled) {
        focusTarget.focus({ preventScroll: true });
      }
      if (this.#todayBtn) {
        this.#todayBtn.disabled = this.#isDateOutOfBounds(today);
      }
      return;
    }

    if (this.#viewMode === 'months') {
      const wrap = document.createElement('div');
      wrap.className = 'grid-wrap';
      const grid = document.createElement('div');
      grid.className = 'choice-grid';
      for (let m = 1; m <= 12; m += 1) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'choice';
        btn.textContent = monthsShort[m - 1] ?? '';
        if (this.#viewMonth === m) {
          btn.classList.add('is-selected');
          btn.setAttribute('aria-pressed', 'true');
        }
        btn.addEventListener('click', () => {
          this.#viewMonth = m;
          this.#viewMode = 'days';
          this.#renderCalendar('zoom-in');
        });
        grid.append(btn);
      }
      wrap.append(grid);
      this.#attachGlidePill(wrap, '.choice');
      view.append(wrap);
      this.#viewport.append(view);
      return;
    }

    const yearStart = Math.floor(this.#viewYear / 12) * 12;
    const wrap = document.createElement('div');
    wrap.className = 'grid-wrap';
    const grid = document.createElement('div');
    grid.className = 'choice-grid';
    for (let i = 0; i < 12; i += 1) {
      const y = yearStart + i;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice';
      btn.textContent = String(y);
      if (this.#viewYear === y) {
        btn.classList.add('is-selected');
        btn.setAttribute('aria-pressed', 'true');
      }
      btn.addEventListener('click', () => {
        this.#viewYear = y;
        this.#viewMode = 'days';
        this.#renderCalendar('zoom-in');
      });
      grid.append(btn);
    }
    wrap.append(grid);
    this.#attachGlidePill(wrap, '.choice');
    view.append(wrap);
    this.#viewport.append(view);
  }

  #attachGlobalListeners(): void {
    if (this.#globalListenersAttached) {
      return;
    }
    this.#globalListenersAttached = true;
    document.addEventListener('pointerdown', this.#handleOutsidePointerDown);
    window.addEventListener('resize', this.#handleWindowResize);
    // Defer scroll listener by one frame so focus-induced scroll on open does not dismiss immediately.
    this.#scrollAttachFrame = requestAnimationFrame(() => {
      this.#scrollAttachFrame = null;
      if (this.#isOpen && this.#globalListenersAttached) {
        window.addEventListener('scroll', this.#handleWindowScroll, true);
      }
    });
  }

  #detachGlobalListeners(): void {
    if (this.#scrollAttachFrame !== null) {
      cancelAnimationFrame(this.#scrollAttachFrame);
      this.#scrollAttachFrame = null;
    }
    if (!this.#globalListenersAttached) {
      return;
    }
    this.#globalListenersAttached = false;
    document.removeEventListener('pointerdown', this.#handleOutsidePointerDown);
    window.removeEventListener('resize', this.#handleWindowResize);
    window.removeEventListener('scroll', this.#handleWindowScroll, true);
  }

  #handleHostClick = (event: MouseEvent): void => {
    if (this.isEffectivelyDisabled() || !this.#control) {
      return;
    }
    const path = event.composedPath();
    if (!path.includes(this.#control) && (!this.#popover || !path.includes(this.#popover))) {
      this.#control.focus();
    }
  };

  #handleControlFocus = (): void => {
    if (
      !this.isEffectivelyDisabled() &&
      !this.readOnly &&
      !this.#suppressAutoOpen &&
      !this.#isOpen
    ) {
      this.#openPopover({ focusGrid: false });
    }
  };

  #handleControlClick = (): void => {
    if (!this.isEffectivelyDisabled() && !this.readOnly && !this.#isOpen) {
      this.#openPopover({ focusGrid: false });
    }
  };

  #handleControlBlur = (): void => {
    queueMicrotask(() => {
      const active = this.#root.activeElement;
      if (this.#control !== active && !this.#popover?.contains(active)) {
        this.#suppressInvalidWhileTyping = false;
        this.markTouched();
        this.syncValidity();
        if (!this.#isOpen) {
          this.handleFieldBlur();
        }
      }
    });
  };

  #handleControlPaste = (event: ClipboardEvent): void => {
    if (this.isEffectivelyDisabled() || this.readOnly || !this.#control) {
      return;
    }
    const pasted = event.clipboardData?.getData('text') ?? '';
    const parsed = parseFlexibleDate(pasted, this.#meta.partOrder);
    if (parsed) {
      event.preventDefault();
      this.#suppressInvalidWhileTyping = true;
      this.#commitDate(parsed, { close: false, restoreFocus: false, emitEvents: true });
      this.#control.setSelectionRange(this.#control.value.length, this.#control.value.length);
      if (this.#isOpen) {
        this.#viewMode = 'days';
        this.#renderCalendar('zoom-in');
      }
    }
  };

  #handleControlKeyDown = (event: KeyboardEvent): void => {
    if (this.isEffectivelyDisabled() || !this.#control) {
      return;
    }

    if (event.key === 'Enter' && !event.isComposing) {
      if (this.#isOpen) {
        // First Enter closes the open calendar without accidentally submitting the form.
        event.preventDefault();
        this.#closePopover({ restoreFocus: false });
      } else {
        this.#suppressInvalidWhileTyping = false;
        this.markTouched();
        this.syncValidity();
        this.form?.requestSubmit();
      }
      return;
    }

    if (this.readOnly) {
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!this.#isOpen) {
        this.#openPopover({ focusGrid: true });
      } else {
        this.#focusCalendarGrid();
      }
      return;
    }

    if (event.key === 'Escape' && this.#isOpen) {
      event.preventDefault();
      this.#closePopover({ restoreFocus: true });
      return;
    }

    if (event.key === 'Tab' && !event.shiftKey && this.#isOpen && this.#popover) {
      event.preventDefault();
      const focusable = getFocusableElements(this.#popover);
      focusable[0]?.focus({ preventScroll: true });
      return;
    }

    // Handle separator keys: absorb duplicates and zero-pad single-digit month/day segments.
    if (event.key === '/' || event.key === '-' || event.key === '.') {
      const start = this.#control.selectionStart ?? this.#control.value.length;
      const end = this.#control.selectionEnd ?? this.#control.value.length;
      if (start === end) {
        event.preventDefault();
        const val = this.#control.value;
        const sep = this.#meta.sep;
        if (start > 0 && val[start - 1] === sep) {
          return;
        }
        if (start === val.length) {
          const parts = val.split(sep);
          const segIdx = parts.length - 1;
          if (segIdx >= 2) {
            return;
          }
          const curSeg = parts[segIdx] ?? '';
          if (!curSeg) {
            return;
          }
          if (this.#meta.lengths[segIdx] === 2 && curSeg.length === 1) {
            parts[segIdx] = curSeg.padStart(2, '0');
          }
          this.#control.value = `${parts.join(sep)}${sep}`;
          this.#control.setSelectionRange(this.#control.value.length, this.#control.value.length);
          this.#suppressInvalidWhileTyping = true;
          this.#syncValueFromText();
        } else if (val[start] === sep) {
          this.#control.setSelectionRange(start + 1, start + 1);
        }
      }
      return;
    }

    if (event.key === 'Backspace') {
      const start = this.#control.selectionStart ?? 0;
      const end = this.#control.selectionEnd ?? 0;
      const val = this.#control.value;
      if (start === end && start > 0 && val[start - 1] === this.#meta.sep) {
        event.preventDefault();
        const cutStart = Math.max(0, start - 2);
        this.#control.value = val.slice(0, cutStart) + val.slice(start);
        this.#control.setSelectionRange(cutStart, cutStart);
        this.#suppressInvalidWhileTyping = true;
        this.#syncValueFromText();
      }
    }
  };

  #handleControlInput = (event: Event): void => {
    if (this.isEffectivelyDisabled() || this.readOnly || !this.#control) {
      return;
    }
    this.#suppressInvalidWhileTyping = true;
    const inputType = event instanceof InputEvent ? (event.inputType ?? '') : '';
    const isDelete = inputType.startsWith('delete');
    const caretAtEnd = (this.#control.selectionStart ?? 0) === this.#control.value.length;

    if (!isDelete && caretAtEnd) {
      const formatted = formatMaskedInput(this.#control.value, this.#meta, {
        allowTrailingSep: true,
      });
      if (formatted !== this.#control.value) {
        this.#control.value = formatted;
        this.#control.setSelectionRange(formatted.length, formatted.length);
      }
    } else if (!isDelete && !caretAtEnd) {
      const prevPos = this.#control.selectionStart ?? 0;
      const cleaned = this.#control.value.replace(/[^\d/.\-]/g, '');
      if (cleaned !== this.#control.value) {
        this.#control.value = cleaned;
        const clamped = Math.min(prevPos, cleaned.length);
        this.#control.setSelectionRange(clamped, clamped);
      }
    }
    this.#syncValueFromText();
  };

  #handleClearClick = (): void => {
    if (this.isEffectivelyDisabled() || this.readOnly) {
      return;
    }
    this.#suppressInvalidWhileTyping = true;
    this.#commitDate(null, { close: false, restoreFocus: false, emitEvents: true });
    this.#focusInput({ suppressOpen: true });
  };

  #handleToggleClick = (): void => {
    if (this.isEffectivelyDisabled() || this.readOnly) {
      return;
    }
    if (this.#isOpen) {
      this.#closePopover({ restoreFocus: true });
    } else {
      this.#openPopover({ focusGrid: false });
      this.#focusInput({ suppressOpen: true });
    }
  };

  #handleDayKeyDown = (event: KeyboardEvent, date: PlainDate, firstDay: number): void => {
    const isRtl = getComputedStyle(this).direction === 'rtl';
    let nextDate: PlainDate | null = null;
    switch (event.key) {
      case 'ArrowRight':
        nextDate = addDays(date, isRtl ? -1 : 1);
        break;
      case 'ArrowLeft':
        nextDate = addDays(date, isRtl ? 1 : -1);
        break;
      case 'ArrowDown':
        nextDate = addDays(date, 7);
        break;
      case 'ArrowUp':
        nextDate = addDays(date, -7);
        break;
      case 'PageDown':
        nextDate = addMonths(date, event.shiftKey ? 12 : 1);
        break;
      case 'PageUp':
        nextDate = addMonths(date, event.shiftKey ? -12 : -1);
        break;
      case 'Home':
        nextDate = addDays(date, -((dayOfWeek(date.year, date.month, date.day) - firstDay + 7) % 7));
        break;
      case 'End':
        nextDate = addDays(
          date,
          6 - ((dayOfWeek(date.year, date.month, date.day) - firstDay + 7) % 7),
        );
        break;
      default:
        return;
    }

    event.preventDefault();
    const monthChanged = nextDate.month !== this.#viewMonth || nextDate.year !== this.#viewYear;
    const dir =
      nextDate.year * 12 + nextDate.month > date.year * 12 + date.month ? 'slide-next' : 'slide-prev';
    this.#focusedDay = nextDate;
    this.#viewYear = nextDate.year;
    this.#viewMonth = nextDate.month;
    this.#renderCalendar(monthChanged ? dir : 'none', nextDate);
  };

  #handlePopoverKeyDown = (event: KeyboardEvent): void => {
    if (!this.#popover) {
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      this.#closePopover({ restoreFocus: true });
      return;
    }
    if (event.key === 'Tab') {
      const items = getFocusableElements(this.#popover);
      if (items.length === 0) {
        return;
      }
      const active = this.#root.activeElement;
      if (event.shiftKey && active === items[0]) {
        event.preventDefault();
        this.#focusInput({ suppressOpen: true });
      } else if (!event.shiftKey && active === items[items.length - 1]) {
        this.#suppressInvalidWhileTyping = false;
        this.markTouched();
        this.syncValidity();
        this.#closePopover({ restoreFocus: false });
      }
    }
  };

  #handleOutsidePointerDown = (event: PointerEvent): void => {
    if (this.#isOpen && !event.composedPath().includes(this)) {
      this.#suppressInvalidWhileTyping = false;
      this.#closePopover({ restoreFocus: false });
      this.markTouched();
      this.syncValidity();
    }
  };

  #handleWindowResize = (): void => {
    if (this.#isOpen) {
      this.#positionPopover();
    }
  };

  #handleWindowScroll = (event: Event): void => {
    if (!this.#isOpen) {
      return;
    }
    if (this.#popover && event.composedPath().includes(this.#popover)) {
      return;
    }
    // Dismiss on outer scroll instead of chasing compositor scroll frames with position: fixed.
    this.#closePopover({ restoreFocus: false });
  };
}

defineElement('peg-date-picker', PegDatePicker);

declare global {
  interface HTMLElementTagNameMap {
    'peg-date-picker': PegDatePicker;
  }
}
