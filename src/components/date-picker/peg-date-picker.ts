import {
  createEl,
  createStyleSheet,
  createSvg,
  defineElement,
} from '../../base/peg-element.ts';
import type { CustomValidityResult, FormControlElement } from '../../base/peg-form-element.ts';
import {
  PopoverController,
  popoverStyles,
  positionAnchoredPopover,
  supportsPopover,
} from '../../base/peg-popover.ts';
import { PegTextFieldElement, textFieldStyles } from '../../base/peg-text-field.ts';
import {
  type DateMaskMeta,
  type PlainDate,
  addDays,
  addMonths,
  applyMaskBackspace,
  applySeparatorKey,
  comparePlainDates,
  dayOfWeek,
  daysInMonth,
  formatAriaDate,
  formatDateForMask,
  formatMaskedInput,
  getDateMaskMeta,
  getFirstDayOfWeek,
  getLocalizedTodayLabel,
  getMonthNames,
  getWeekdayNames,
  isSameDate,
  parseFlexibleDate,
  parseIsoDate,
  parseStrictMaskDate,
  resolveLocale,
  toIsoDate,
  todayPlainDate,
  validateDatePickerAttributes,
} from './date-utils.ts';
import datePickerCss from './peg-date-picker.css';

const styles = createStyleSheet(datePickerCss);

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

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex="0"]'),
  ).filter((el) => el.offsetParent !== null);
}

type CalendarViewMode = 'days' | 'months' | 'years';
type CalendarAnim = 'none' | 'slide-next' | 'slide-prev' | 'zoom-in';

/**
 * Form-associated localized single-date picker with smart mask typing,
 * paste normalization, inline clear, and an anchored calendar popover.
 * Uses the nearest `[lang]` ancestor (or `<html lang>`) + `navigator.language`
 * via `Intl.DateTimeFormat`, with optional attributes to override UI/ARIA labels.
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
    'lang',
    'clear-label',
    'toggle-label',
    'dialog-label',
    'previous-label',
    'next-label',
    'today-label',
    'invalid-date-message',
    'aria-label',
    'aria-labelledby',
    'aria-describedby',
  ] as const;

  readonly #root: ShadowRoot;
  readonly #popoverCtrl: PopoverController;
  #field: HTMLDivElement | null = null;
  #control: HTMLInputElement | null = null;
  #clearBtn: HTMLButtonElement | null = null;
  #toggleBtn: HTMLButtonElement | null = null;
  #popover: HTMLDivElement | null = null;
  #prevBtn: HTMLButtonElement | null = null;
  #monthBtn: HTMLButtonElement | null = null;
  #yearBtn: HTMLButtonElement | null = null;
  #nextBtn: HTMLButtonElement | null = null;
  #srStatus: HTMLSpanElement | null = null;
  #viewport: HTMLDivElement | null = null;
  #todayBtn: HTMLButtonElement | null = null;
  #nativeDate: HTMLInputElement | null = null;

  #locale: string;
  #meta: DateMaskMeta;
  #value: PlainDate | null = null;
  #dirty = false;
  #hasBadInput = false;
  #suppressInvalidWhileTyping = false;
  #suppressAutoOpen = false;

  #viewMode: CalendarViewMode = 'days';
  #viewYear = 0;
  #viewMonth = 1;
  #focusedDay: PlainDate;

  constructor() {
    super();
    this.#root = this.attachShadowRoot([textFieldStyles, popoverStyles, styles]);
    this.#popoverCtrl = new PopoverController(this, {
      onOutsidePointerDown: () => {
        this.#suppressInvalidWhileTyping = false;
        this.#closePopover({ restoreFocus: false });
        if (this.#dirty) {
          this.markTouched();
          this.syncValidity();
        }
      },
      onResize: () => this.#positionPopover(),
      onScrollOutside: () => this.#closePopover({ restoreFocus: false }),
      onCloseFromRegistry: () => this.#closePopover({ restoreFocus: false }),
    });
    this.#locale = this.#resolveCurrentLocale();
    this.#meta = getDateMaskMeta(this.#locale);
    const today = todayPlainDate();
    this.#viewYear = today.year;
    this.#viewMonth = today.month;
    this.#focusedDay = today;
    this.addEventListener('click', this.#handleHostClick);
    this.addEventListener('invalid', () => {
      this.#suppressInvalidWhileTyping = false;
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
    if (this.#popoverCtrl.isOpen) {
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
    this.setAttribute('min', value);
  }

  /** Maximum selectable ISO date (`YYYY-MM-DD`). */
  get max(): string {
    return this.getAttribute('max') ?? '';
  }

  set max(value: string) {
    this.setAttribute('max', value);
  }

  /** Accessible label for the inline clear button. Defaults to `'Clear date'`. */
  get clearLabel(): string {
    return this.getAttribute('clear-label') ?? 'Clear date';
  }

  set clearLabel(value: string) {
    this.setAttribute('clear-label', value);
  }

  /** Accessible label for the calendar toggle button. Defaults to `'Toggle calendar'`. */
  get toggleLabel(): string {
    return this.getAttribute('toggle-label') ?? 'Toggle calendar';
  }

  set toggleLabel(value: string) {
    this.setAttribute('toggle-label', value);
  }

  /** Accessible label for the calendar dialog. Defaults to `'Choose date'`. */
  get dialogLabel(): string {
    return this.getAttribute('dialog-label') ?? 'Choose date';
  }

  set dialogLabel(value: string) {
    this.setAttribute('dialog-label', value);
  }

  /** Accessible label for the previous period button. Defaults to `'Previous'`. */
  get previousLabel(): string {
    return this.getAttribute('previous-label') ?? 'Previous';
  }

  set previousLabel(value: string) {
    this.setAttribute('previous-label', value);
  }

  /** Accessible label for the next period button. Defaults to `'Next'`. */
  get nextLabel(): string {
    return this.getAttribute('next-label') ?? 'Next';
  }

  set nextLabel(value: string) {
    this.setAttribute('next-label', value);
  }

  /** Label for the footer Today shortcut. Defaults to `Intl.RelativeTimeFormat` for the active locale. */
  get todayLabel(): string {
    return this.getAttribute('today-label') ?? getLocalizedTodayLabel(this.#locale);
  }

  set todayLabel(value: string) {
    this.setAttribute('today-label', value);
  }

  /** Validation message shown for incomplete/unparseable date input. */
  get invalidDateMessage(): string {
    return this.getAttribute('invalid-date-message') ?? '';
  }

  set invalidDateMessage(value: string) {
    this.setAttribute('invalid-date-message', value);
  }

  /** Re-reads nearest `[lang]` / `<html lang>` and updates placeholder, formatted text, and labels. */
  refreshLocale(): void {
    const nextLocale = this.#resolveCurrentLocale();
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
    this.#syncUiLabels();
    this.#syncNativeAndActions();
    if (this.#popoverCtrl.isOpen) {
      this.#renderCalendar('none');
      this.#positionPopover();
    }
  }

  override reportValidity(): boolean {
    this.#suppressInvalidWhileTyping = false;
    return super.reportValidity();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    ensureLangObserver(this);
    this.refreshLocale();
    this.#ensureDom();
    this.#syncAttributes();
    this.#syncUiLabels();
    if (!this.#dirty) {
      this.#applyIsoValue(this.getAttribute('value'));
    }
    this.#syncNativeAndActions();
    if (this.#control) {
      this.initAccessibleName(this.#root, this.#control);
    }
    this.syncValidity();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    removeLangObserver(this);
    this.#popoverCtrl.destroy(this.#popover);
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
    if (name === 'lang') {
      this.refreshLocale();
    }
    if (name === 'value' && !this.#dirty) {
      this.#hasBadInput = false;
      this.#applyIsoValue(newValue);
    }
    this.#syncAttributes();
    this.#syncUiLabels();
    this.#syncNativeAndActions();
    if ((this.isEffectivelyDisabled() || this.readOnly) && this.#popoverCtrl.isOpen) {
      this.#closePopover({ restoreFocus: false });
    }
    if (this.#popoverCtrl.isOpen && (name === 'min' || name === 'max')) {
      this.#renderCalendar('none');
    }
    this.syncValidity();
    if (
      (name === 'aria-label' || name === 'aria-labelledby' || name === 'aria-describedby') &&
      this.#control
    ) {
      this.syncAccessibleName(this.#root, this.#control);
    }
  }

  override formDisabledCallback(disabled: boolean): void {
    super.formDisabledCallback(disabled);
    this.#syncNativeAndActions();
    if (this.isEffectivelyDisabled() && this.#popoverCtrl.isOpen) {
      this.#closePopover({ restoreFocus: false });
    }
  }

  /** Restores the initial `value` attribute on `<form>` reset. */
  formResetCallback(): void {
    this.#dirty = false;
    this.#hasBadInput = false;
    this.#suppressInvalidWhileTyping = false;
    this.#applyIsoValue(this.getAttribute('value'));
    this.resetTouched();
    this.#syncNativeAndActions();
    this.syncValidity();
    if (this.#popoverCtrl.isOpen) {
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

  protected override shouldShowInvalid(): boolean {
    return this.isTouched() && !this.#suppressInvalidWhileTyping;
  }

  protected override resolveCustomValidity(): CustomValidityResult | null {
    if (!this.#nativeDate) {
      return null;
    }
    this.#nativeDate.disabled = this.isEffectivelyDisabled();
    this.#nativeDate.required = this.required;
    this.syncOptionalAttr(this.#nativeDate, 'min', parseIsoDate(this.min) ? this.min.trim() : null);
    this.syncOptionalAttr(this.#nativeDate, 'max', parseIsoDate(this.max) ? this.max.trim() : null);
    this.#nativeDate.value = toIsoDate(this.#value);

    const hasBad = !this.isEffectivelyDisabled() && this.#hasBadInput;
    const customMsg = this.getCustomValidityMessage();
    const invalidMsg =
      this.invalidDateMessage || `Enter a valid date (${this.#meta.template}).`;
    this.#nativeDate.setCustomValidity(hasBad && !customMsg ? invalidMsg : customMsg);

    const valid = !hasBad && this.#nativeDate.validity.valid;
    if (valid) {
      return { valid: true };
    }
    const flags: ValidityStateFlags = {};
    const state = this.#nativeDate.validity;
    if (state.valueMissing) flags.valueMissing = true;
    if (state.rangeUnderflow) flags.rangeUnderflow = true;
    if (state.rangeOverflow) flags.rangeOverflow = true;
    if (state.badInput || hasBad) flags.badInput = true;
    if (state.customError && !hasBad) flags.customError = true;
    return {
      valid: false,
      flags,
      message: this.#nativeDate.validationMessage || invalidMsg,
    };
  }

  #resolveCurrentLocale(): string {
    const hostLang =
      typeof this.closest === 'function' ? this.closest('[lang]')?.getAttribute('lang') : null;
    const docLang =
      hostLang ??
      (typeof document !== 'undefined' ? (document.documentElement.getAttribute('lang') ?? '') : '');
    const navLang = typeof navigator !== 'undefined' ? (navigator.language ?? 'en-US') : 'en-US';
    return resolveLocale(docLang, navLang);
  }

  #applyIsoValue(raw: string | null): void {
    const parsed = parseIsoDate(raw);
    this.#value = parsed;
    if (this.#control) {
      this.#control.value = parsed ? formatDateForMask(parsed, this.#meta) : '';
    }
    if (parsed) {
      this.#viewYear = parsed.year;
      this.#viewMonth = parsed.month;
      this.#focusedDay = parsed;
    }
  }

  #ensureDom(): void {
    if (this.#control) {
      return;
    }

    const existingControl = this.#root.querySelector<HTMLElement>('[part="control"]');
    const control =
      existingControl instanceof HTMLInputElement
        ? existingControl
        : createEl('input', { id: 'control', class: 'control', part: 'control' });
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

    let actions = field.querySelector<HTMLDivElement>('.actions');
    if (!actions) {
      actions = createEl('div', { class: 'actions' });
      field.append(actions);
    }

    let clearBtn = actions.querySelector<HTMLButtonElement>('[part="clear"]');
    if (!clearBtn) {
      clearBtn = createEl(
        'button',
        { type: 'button', class: 'icon-btn is-clear', part: 'clear', tabindex: '-1' },
        createClearIcon(),
      );
      actions.append(clearBtn);
    }

    let toggleBtn = actions.querySelector<HTMLButtonElement>('[part="toggle"]');
    if (!toggleBtn) {
      toggleBtn = createEl(
        'button',
        {
          type: 'button',
          class: 'icon-btn',
          part: 'toggle',
          tabindex: '-1',
          'aria-expanded': 'false',
        },
        createCalendarIcon(),
      );
      actions.append(toggleBtn);
    }

    let popover =
      this.#root.querySelector<HTMLDivElement>('[part="popover"]') ??
      this.#root.querySelector<HTMLDivElement>('#popover');
    if (!popover) {
      popover = createEl('div', {
        id: 'popover',
        class: 'popover peg-popover',
        part: 'popover',
        role: 'dialog',
      });
      this.#root.append(popover);
    } else {
      popover.id = popover.id || 'popover';
      popover.classList.add('popover', 'peg-popover');
      popover.setAttribute('role', 'dialog');
    }
    if (supportsPopover) {
      popover.setAttribute('popover', 'manual');
    }

    let cal = popover.querySelector<HTMLDivElement>('.cal');
    if (!cal) {
      cal = createEl('div', { class: 'cal', part: 'calendar' });
      popover.prepend(cal);
    }

    let header = cal.querySelector<HTMLDivElement>('.cal-header');
    if (!header) {
      header = createEl('div', { class: 'cal-header' });
      cal.prepend(header);
    }

    // Build header buttons once so keyboard focus survives month/year navigation.
    let prevBtn = header.querySelector<HTMLButtonElement>('.nav-btn[data-nav="prev"]');
    let nextBtn = header.querySelector<HTMLButtonElement>('.nav-btn[data-nav="next"]');
    let monthBtn = header.querySelector<HTMLButtonElement>('.text-tab[data-tab="month"]');
    let yearBtn = header.querySelector<HTMLButtonElement>('.text-tab[data-tab="year"]');

    if (!prevBtn || !nextBtn || !monthBtn || !yearBtn) {
      prevBtn = createEl(
        'button',
        { type: 'button', class: 'nav-btn', 'data-nav': 'prev' },
        createChevronIcon('15 18 9 12 15 6'),
      );
      nextBtn = createEl(
        'button',
        { type: 'button', class: 'nav-btn', 'data-nav': 'next' },
        createChevronIcon('9 18 15 12 9 6'),
      );
      monthBtn = createEl('button', { type: 'button', class: 'text-tab', 'data-tab': 'month' });
      yearBtn = createEl('button', { type: 'button', class: 'text-tab', 'data-tab': 'year' });
      header.replaceChildren(
        prevBtn,
        createEl('div', { class: 'text-triggers' }, monthBtn, yearBtn),
        nextBtn,
      );
    }

    let srStatus = popover.querySelector<HTMLSpanElement>('.sr-status');
    if (!srStatus) {
      srStatus = createEl('span', { class: 'sr-status', 'aria-live': 'polite' });
      cal.append(srStatus);
    }

    let viewport = cal.querySelector<HTMLDivElement>('.viewport');
    if (!viewport) {
      viewport = createEl('div', { class: 'viewport' });
      cal.append(viewport);
    }

    let footer = popover.querySelector<HTMLDivElement>('.footer');
    let todayBtn = footer?.querySelector<HTMLButtonElement>('.foot-btn') ?? null;
    if (!footer) {
      todayBtn = createEl('button', { type: 'button', class: 'foot-btn' });
      footer = createEl('div', { class: 'footer' }, todayBtn);
      popover.append(footer);
    } else if (!todayBtn) {
      todayBtn = createEl('button', { type: 'button', class: 'foot-btn' });
      footer.append(todayBtn);
    }

    let nativeDate = this.#root.querySelector<HTMLInputElement>('input.native-date');
    if (!nativeDate) {
      nativeDate = createEl('input', {
        type: 'date',
        class: 'native-date',
        hidden: true,
        tabindex: '-1',
        'aria-hidden': 'true',
      });
      this.#root.append(nativeDate);
    }

    control.addEventListener('focus', this.#handleControlFocus);
    control.addEventListener('click', this.#handleControlClick);
    control.addEventListener('blur', this.#handleControlBlur);
    control.addEventListener('paste', this.#handleControlPaste);
    control.addEventListener('keydown', this.#handleControlKeyDown);
    control.addEventListener('input', this.#handleControlInput);
    clearBtn.addEventListener('click', this.#handleClearClick);
    toggleBtn.addEventListener('click', this.#handleToggleClick);
    prevBtn.addEventListener('click', () => this.#navigatePeriod(-1));
    nextBtn.addEventListener('click', () => this.#navigatePeriod(1));
    monthBtn.addEventListener('click', () => {
      this.#viewMode = this.#viewMode === 'months' ? 'days' : 'months';
      this.#renderCalendar('zoom-in', undefined, this.#viewMode === 'months');
    });
    yearBtn.addEventListener('click', () => {
      this.#viewMode = this.#viewMode === 'years' ? 'days' : 'years';
      this.#renderCalendar('zoom-in', undefined, this.#viewMode === 'years');
    });
    todayBtn.addEventListener('click', () => {
      const today = todayPlainDate();
      if (!this.#isDateOutOfBounds(today)) {
        this.#commitDate(today, { close: true, restoreFocus: true, emitEvents: true });
      }
    });
    popover.addEventListener('keydown', this.#handlePopoverKeyDown);

    this.#field = field;
    this.#control = control;
    this.#clearBtn = clearBtn;
    this.#toggleBtn = toggleBtn;
    this.#popover = popover;
    this.#prevBtn = prevBtn;
    this.#monthBtn = monthBtn;
    this.#yearBtn = yearBtn;
    this.#nextBtn = nextBtn;
    this.#srStatus = srStatus;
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

  #syncUiLabels(): void {
    this.#clearBtn?.setAttribute('aria-label', this.clearLabel);
    this.#toggleBtn?.setAttribute('aria-label', this.toggleLabel);
    this.#popover?.setAttribute('aria-label', this.dialogLabel);
    this.#prevBtn?.setAttribute('aria-label', this.previousLabel);
    this.#nextBtn?.setAttribute('aria-label', this.nextLabel);
    if (this.#todayBtn) {
      this.#todayBtn.textContent = this.todayLabel;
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
    return Boolean(
      (minDate && comparePlainDates(date, minDate) < 0) ||
        (maxDate && comparePlainDates(date, maxDate) > 0),
    );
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
    } else if (this.#popoverCtrl.isOpen) {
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
      if (this.#popoverCtrl.isOpen) {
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
        if (this.#popoverCtrl.isOpen) {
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
        if (this.#popoverCtrl.isOpen) {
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
      this.#popoverCtrl.isOpen ||
      !this.#field ||
      !this.#popover ||
      !this.#control ||
      !this.#toggleBtn
    ) {
      return;
    }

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
    this.#popoverCtrl.open(this.#popover);
    this.#positionPopover();
    void this.#popover.offsetWidth;
    this.#field.classList.add('is-open');
    this.#popover.classList.add('is-open');
    this.#control.setAttribute('aria-expanded', 'true');
    this.#toggleBtn.setAttribute('aria-expanded', 'true');

    if (focusGrid) {
      this.#focusCalendarGrid();
    }
  }

  #closePopover({ restoreFocus }: { restoreFocus: boolean }): void {
    if (!this.#popoverCtrl.isOpen || !this.#field || !this.#popover || !this.#control || !this.#toggleBtn) {
      return;
    }
    this.#popoverCtrl.close(this.#popover);
    this.#field.classList.remove('is-open');
    this.#control.setAttribute('aria-expanded', 'false');
    this.#toggleBtn.setAttribute('aria-expanded', 'false');

    if (restoreFocus) {
      this.#focusInput({ suppressOpen: true });
    } else if (this.#root.activeElement !== this.#control) {
      this.handleFieldBlur();
    }
  }

  #navigatePeriod(delta: number): void {
    const anim: CalendarAnim = delta > 0 ? 'slide-next' : 'slide-prev';
    if (this.#viewMode === 'days') {
      const next = addMonths({ year: this.#viewYear, month: this.#viewMonth, day: 1 }, delta);
      this.#viewYear = next.year;
      this.#viewMonth = next.month;
    } else if (this.#viewMode === 'months') {
      this.#viewYear = Math.max(100, Math.min(9999, this.#viewYear + delta));
    } else {
      this.#viewYear = Math.max(100, Math.min(9999, this.#viewYear + delta * 12));
    }
    this.#renderCalendar(anim, undefined, false, true);
  }

  #attachGlidePill(container: HTMLElement, itemSelector: string): void {
    const pill = createEl('span', { class: 'glide-pill', 'aria-hidden': 'true' });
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
      if (!hasPositioned || this.isReducedMotion()) {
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

  #renderHeader(monthsLong: readonly string[], announce: boolean): void {
    const monthName = monthsLong[this.#viewMonth - 1] ?? '';
    if (this.#monthBtn) {
      this.#monthBtn.classList.toggle('is-active', this.#viewMode === 'months');
      this.#monthBtn.setAttribute('aria-expanded', String(this.#viewMode === 'months'));
      this.#monthBtn.replaceChildren(monthName, createChevronIcon('6 9 12 15 18 9'));
    }
    if (this.#yearBtn) {
      this.#yearBtn.classList.toggle('is-active', this.#viewMode === 'years');
      this.#yearBtn.setAttribute('aria-expanded', String(this.#viewMode === 'years'));
      this.#yearBtn.replaceChildren(String(this.#viewYear), createChevronIcon('6 9 12 15 18 9'));
    }
    if (announce && this.#srStatus) {
      if (this.#viewMode === 'days') {
        this.#srStatus.textContent = `${monthName} ${this.#viewYear}`;
      } else if (this.#viewMode === 'months') {
        this.#srStatus.textContent = String(this.#viewYear);
      } else {
        const start = Math.floor(this.#viewYear / 12) * 12;
        this.#srStatus.textContent = `${start}–${start + 11}`;
      }
    }
  }

  #renderDaysView(
    view: HTMLDivElement,
    monthsLong: readonly string[],
    focusDate?: PlainDate,
  ): void {
    const locale = this.#locale;
    const firstDay = getFirstDayOfWeek(locale);
    const weekdays = getWeekdayNames(locale, firstDay);
    const today = todayPlainDate();

    const wdRow = createEl('div', { class: 'weekdays', 'aria-hidden': 'true' });
    for (const wd of weekdays) {
      wdRow.append(createEl('span', { class: 'weekday' }, wd));
    }

    const wrap = createEl('div', { class: 'grid-wrap' });
    const grid = createEl('div', {
      class: 'day-grid',
      role: 'group',
      'aria-label': `${monthsLong[this.#viewMonth - 1] ?? ''} ${this.#viewYear}`,
    });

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

      const classes = ['day'];
      if (isOutside) classes.push('is-outside');
      if (isSelected) classes.push('is-selected');
      if (isToday) classes.push('is-today');

      const btn = createEl(
        'button',
        {
          type: 'button',
          class: classes.join(' '),
          'data-iso': toIsoDate(d),
          'aria-label': formatAriaDate(d, locale),
          tabindex: isFocused ? '0' : '-1',
          disabled: isDisabled,
          'aria-disabled': isDisabled ? 'true' : null,
          'aria-pressed': isSelected ? 'true' : null,
          'aria-current': isToday ? 'date' : null,
        },
        String(d.day),
      );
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
    this.#viewport?.append(view);

    if (focusDate && focusTarget && !focusTarget.disabled) {
      focusTarget.focus({ preventScroll: true });
    }
    if (this.#todayBtn) {
      this.#todayBtn.disabled = this.#isDateOutOfBounds(today);
    }
  }

  #renderChoiceView(
    view: HTMLDivElement,
    items: readonly { label: string; ariaLabel?: string; selected: boolean; onSelect: () => void }[],
    focusSelected: boolean,
  ): void {
    const wrap = createEl('div', { class: 'grid-wrap' });
    const grid = createEl('div', { class: 'choice-grid' });
    const buttons: HTMLButtonElement[] = [];

    items.forEach((item, index) => {
      const btn = createEl(
        'button',
        {
          type: 'button',
          class: item.selected ? 'choice is-selected' : 'choice',
          'aria-label': item.ariaLabel ?? null,
          'aria-pressed': item.selected ? 'true' : null,
        },
        item.label,
      );
      btn.addEventListener('click', item.onSelect);
      btn.addEventListener('keydown', (event) => this.#handleChoiceKeyDown(event, buttons, index));
      buttons.push(btn);
      grid.append(btn);
    });

    wrap.append(grid);
    this.#attachGlidePill(wrap, '.choice');
    view.append(wrap);
    this.#viewport?.append(view);

    if (focusSelected) {
      const selectedIdx = items.findIndex((item) => item.selected);
      buttons[selectedIdx >= 0 ? selectedIdx : 0]?.focus({ preventScroll: true });
    }
  }

  #renderCalendar(
    anim: CalendarAnim,
    focusDate?: PlainDate,
    focusSelectedChoice = false,
    announce = false,
  ): void {
    if (!this.#viewport) {
      return;
    }

    const monthsLong = getMonthNames(this.#locale, 'long');
    this.#renderHeader(monthsLong, announce);

    this.#viewport.replaceChildren();
    const view = createEl('div', { class: 'view' });
    if (anim !== 'none' && !this.isReducedMotion()) {
      view.classList.add(`is-${anim}`);
    }

    if (this.#viewMode === 'days') {
      this.#renderDaysView(view, monthsLong, focusDate);
      return;
    }

    if (this.#viewMode === 'months') {
      const monthsShort = getMonthNames(this.#locale, 'short');
      const items = Array.from({ length: 12 }, (_, idx) => {
        const m = idx + 1;
        return {
          label: monthsShort[idx] ?? '',
          ariaLabel: `${monthsLong[idx] ?? ''} ${this.#viewYear}`,
          selected: this.#viewMonth === m,
          onSelect: () => {
            this.#viewMonth = m;
            this.#viewMode = 'days';
            const day = Math.min(this.#focusedDay.day, daysInMonth(this.#viewYear, m));
            const target: PlainDate = { year: this.#viewYear, month: m, day };
            this.#focusedDay = target;
            this.#renderCalendar('zoom-in', target);
          },
        };
      });
      this.#renderChoiceView(view, items, focusSelectedChoice);
      return;
    }

    const yearStart = Math.floor(this.#viewYear / 12) * 12;
    const items = Array.from({ length: 12 }, (_, idx) => {
      const y = yearStart + idx;
      return {
        label: String(y),
        selected: this.#viewYear === y,
        onSelect: () => {
          this.#viewYear = y;
          this.#viewMode = 'days';
          const day = Math.min(this.#focusedDay.day, daysInMonth(y, this.#viewMonth));
          const target: PlainDate = { year: y, month: this.#viewMonth, day };
          this.#focusedDay = target;
          this.#renderCalendar('zoom-in', target);
        },
      };
    });
    this.#renderChoiceView(view, items, focusSelectedChoice);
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
      !this.#popoverCtrl.isOpen
    ) {
      this.#openPopover({ focusGrid: false });
    }
  };

  #handleControlClick = (): void => {
    if (!this.isEffectivelyDisabled() && !this.readOnly && !this.#popoverCtrl.isOpen) {
      this.#openPopover({ focusGrid: false });
    }
  };

  #handleControlBlur = (): void => {
    queueMicrotask(() => {
      const active = this.#root.activeElement;
      if (this.#control !== active && !this.#popover?.contains(active)) {
        this.#suppressInvalidWhileTyping = false;
        if (this.#dirty) {
          this.markTouched();
          this.syncValidity();
        }
        if (!this.#popoverCtrl.isOpen) {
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
      if (this.#popoverCtrl.isOpen) {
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
      if (this.#popoverCtrl.isOpen) {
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
      if (!this.#popoverCtrl.isOpen) {
        this.#openPopover({ focusGrid: true });
      } else {
        this.#focusCalendarGrid();
      }
      return;
    }

    if (event.key === 'Escape' && this.#popoverCtrl.isOpen) {
      event.preventDefault();
      this.#closePopover({ restoreFocus: true });
      return;
    }

    if (event.key === 'Tab' && !event.shiftKey && this.#popoverCtrl.isOpen && this.#popover) {
      event.preventDefault();
      const focusable = getFocusableElements(this.#popover);
      focusable[0]?.focus({ preventScroll: true });
      return;
    }

    const start = this.#control.selectionStart ?? this.#control.value.length;
    const end = this.#control.selectionEnd ?? this.#control.value.length;
    if (start !== end) {
      return;
    }

    if (event.key === '/' || event.key === '-' || event.key === '.') {
      const edit = applySeparatorKey(this.#control.value, start, this.#meta);
      if (edit) {
        event.preventDefault();
        this.#control.value = edit.value;
        this.#control.setSelectionRange(edit.caret, edit.caret);
        if (edit.changed) {
          this.#suppressInvalidWhileTyping = true;
          this.#syncValueFromText();
        }
      }
      return;
    }

    if (event.key === 'Backspace') {
      const edit = applyMaskBackspace(this.#control.value, start, this.#meta);
      if (edit) {
        event.preventDefault();
        this.#control.value = edit.value;
        this.#control.setSelectionRange(edit.caret, edit.caret);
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
    if (this.#popoverCtrl.isOpen) {
      this.#closePopover({ restoreFocus: true });
    } else {
      this.#openPopover({ focusGrid: false });
      this.#focusInput({ suppressOpen: true });
    }
  };

  #handleChoiceKeyDown(
    event: KeyboardEvent,
    buttons: readonly HTMLButtonElement[],
    index: number,
  ): void {
    const isRtl = getComputedStyle(this).direction === 'rtl';
    let delta = 0;
    if (event.key === 'ArrowRight') {
      delta = isRtl ? -1 : 1;
    } else if (event.key === 'ArrowLeft') {
      delta = isRtl ? 1 : -1;
    } else if (event.key === 'ArrowDown') {
      delta = 3;
    } else if (event.key === 'ArrowUp') {
      delta = -3;
    } else {
      return;
    }
    event.preventDefault();
    const next = Math.max(0, Math.min(buttons.length - 1, index + delta));
    buttons[next]?.focus({ preventScroll: true });
  }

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
    this.#renderCalendar(monthChanged ? dir : 'none', nextDate, false, monthChanged);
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
        if (this.#dirty) {
          this.markTouched();
          this.syncValidity();
        }
        this.#closePopover({ restoreFocus: false });
      }
    }
  };
}

defineElement('peg-date-picker', PegDatePicker);

declare global {
  interface HTMLElementTagNameMap {
    'peg-date-picker': PegDatePicker;
  }
}
