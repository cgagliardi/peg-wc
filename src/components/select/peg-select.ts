import { createStyleSheet, defineElement } from '../../base/peg-element.ts';
import { type FormControlElement, PegFormElement } from '../../base/peg-form-element.ts';
import { validateSelectAttributes } from '../../base/validators.ts';
import selectCss from './peg-select.css';

const styles = createStyleSheet(selectCss);

const SVG_NS = 'http://www.w3.org/2000/svg';
const supportsPopover =
  typeof HTMLElement !== 'undefined' && typeof HTMLElement.prototype.showPopover === 'function';

interface OptionEntry {
  index: number;
  value: string;
  label: string;
  disabled: boolean;
  isPlaceholder: boolean;
  iconSource: Element | null;
  el: HTMLDivElement;
}

let activeOpenSelect: PegSelect | null = null;

function createInlineIconSvg(pathTag: 'polyline', points: string, strokeWidth: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', strokeWidth);
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const shape = document.createElementNS(SVG_NS, pathTag);
  shape.setAttribute('points', points);
  svg.append(shape);
  return svg;
}

function findOptionIcon(option: HTMLOptionElement): Element | null {
  for (const child of Array.from(option.children)) {
    if (child.getAttribute('slot') === 'icon') {
      return child;
    }
  }
  return null;
}

function cloneIconNode(source: Element): Element {
  const clone = source.cloneNode(true) as Element;
  clone.removeAttribute('slot');
  clone.removeAttribute('id');
  for (const node of Array.from(clone.querySelectorAll('[id]'))) {
    node.removeAttribute('id');
  }
  clone.setAttribute('aria-hidden', 'true');
  return clone;
}

function getOptionLabel(option: HTMLOptionElement): string {
  const attrLabel = option.getAttribute('label');
  if (attrLabel !== null) {
    return attrLabel;
  }
  let text = '';
  for (const node of Array.from(option.childNodes)) {
    if (node.nodeType === Node.ELEMENT_NODE && (node as Element).getAttribute('slot') === 'icon') {
      continue;
    }
    text += node.textContent ?? '';
  }
  return text.replace(/\s+/g, ' ').trim();
}

function createNativeOptionClone(option: HTMLOptionElement): HTMLOptionElement {
  const nativeOpt = document.createElement('option');
  nativeOpt.value = option.hasAttribute('value') ? option.value : getOptionLabel(option);
  nativeOpt.textContent = getOptionLabel(option);
  nativeOpt.disabled = option.disabled;
  nativeOpt.selected = option.hasAttribute('selected');
  nativeOpt.defaultSelected = option.hasAttribute('selected');
  return nativeOpt;
}

/**
 * Form-associated single-select control with an animated top-layer dropdown,
 * gliding active-option pill, `slot="icon"` support inside `<option>` elements,
 * full keyboard navigation, and mirrored light-DOM `<option>`/`<optgroup>` state.
 * `multiple` is intentionally omitted in v1.
 */
export class PegSelect extends PegFormElement {
  static observedAttributes = [
    'name',
    'value',
    'disabled',
    'required',
    'multiple',
    'autocomplete',
    'aria-label',
  ] as const;

  readonly #root: ShadowRoot;
  #field: HTMLDivElement | null = null;
  #trigger: HTMLButtonElement | null = null;
  #sizer: HTMLSpanElement | null = null;
  #valueDisplay: HTMLSpanElement | null = null;
  #menu: HTMLDivElement | null = null;
  #list: HTMLDivElement | null = null;
  #glidePill: HTMLSpanElement | null = null;
  #nativeSelect: HTMLSelectElement | null = null;
  #observer: MutationObserver | null = null;

  #entries: OptionEntry[] = [];
  #dirty = false;
  #pendingValue: string | null = null;
  #selectedIndex = -1;
  #activeIndex = -1;
  #isOpen = false;
  #wasInvalid = false;
  #closeTimer: number | null = null;
  #typeBuffer = '';
  #typeTimer: number | null = null;
  #globalListenersAttached = false;

  constructor() {
    super();
    this.#root = this.attachShadowRoot(styles);
    this.addEventListener('invalid', () => {
      this.#triggerBump();
    });
    this.addEventListener('click', (event) => {
      if (this.isEffectivelyDisabled() || !this.#trigger) {
        return;
      }
      // WebKit dispatches external <label for="..."> clicks to the host without
      // forwarding focus into the shadow combobox button.
      const path = event.composedPath();
      if (!path.includes(this.#trigger) && (!this.#menu || !path.includes(this.#menu))) {
        this.#trigger.focus();
      }
    });
  }

  /** Currently selected option value. */
  get value(): string {
    if (this.#nativeSelect) {
      return this.#nativeSelect.value;
    }
    return this.#pendingValue ?? this.getAttribute('value') ?? '';
  }

  set value(value: string) {
    this.#dirty = true;
    this.#pendingValue = value;
    this.#ensureDom();
    if (this.#nativeSelect) {
      this.#nativeSelect.value = value;
      this.#selectedIndex = this.#nativeSelect.selectedIndex;
      this.internals?.setFormValue(this.#nativeSelect.value);
    }
    this.#renderSelectedValue(false);
    this.syncValidity();
  }

  /** Index of the currently selected option, or `-1` when none is selected. */
  get selectedIndex(): number {
    return this.#nativeSelect?.selectedIndex ?? -1;
  }

  set selectedIndex(index: number) {
    this.#dirty = true;
    this.#ensureDom();
    if (this.#nativeSelect) {
      this.#nativeSelect.selectedIndex = index;
      this.#selectedIndex = this.#nativeSelect.selectedIndex;
      this.#pendingValue = this.#nativeSelect.value;
      this.internals?.setFormValue(this.#nativeSelect.value);
    }
    this.#renderSelectedValue(false);
    this.syncValidity();
  }

  /** Live collection of mirrored `<option>` elements inside the hidden native `<select>`. */
  get options(): HTMLOptionsCollection | null {
    return this.#nativeSelect?.options ?? null;
  }

  get autocomplete(): string {
    return this.getAttribute('autocomplete') ?? '';
  }

  set autocomplete(value: string) {
    this.setAttribute('autocomplete', value);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#ensureDom();
    this.#syncAttributes();
    this.#mirrorOptions();
    this.#observeLightDom();
    this.#syncLabels();
    // Re-sync after initial HTML parsing so trailing `<label for="...">` elements resolve.
    queueMicrotask(() => {
      if (this.isConnected && this.#trigger) {
        this.#syncLabels();
      }
    });
  }

  disconnectedCallback(): void {
    this.#observer?.disconnect();
    this.#observer = null;
    this.#detachGlobalListeners();
    this.#clearTimers();
    if (this.#isOpen) {
      this.#isOpen = false;
      this.#finishHide();
    }
    if (activeOpenSelect === this) {
      activeOpenSelect = null;
    }
    this.#field?.classList.remove('is-open', 'is-pressing', 'is-bumping');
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
    this.#syncAttributes();
    if (name === 'value' && !this.#dirty && this.#nativeSelect) {
      if (newValue !== null) {
        this.#nativeSelect.value = newValue;
        this.#selectedIndex = this.#nativeSelect.selectedIndex;
        this.internals?.setFormValue(this.#nativeSelect.value);
        this.#renderSelectedValue(false);
      } else {
        this.#mirrorOptions();
      }
    }
    if (this.isEffectivelyDisabled() && this.#isOpen) {
      this.#closeMenu({ restoreFocus: false });
    }
    this.syncValidity();
    if (name === 'aria-label') {
      this.#syncLabels();
    }
  }

  /** Syncs `<fieldset disabled>` state onto the trigger and recessed `.field` shell. */
  override formDisabledCallback(disabled: boolean): void {
    super.formDisabledCallback(disabled);
    const effectivelyDisabled = this.isEffectivelyDisabled();
    if (this.#trigger) {
      this.#trigger.disabled = effectivelyDisabled;
    }
    this.#field?.classList.toggle('is-disabled', effectivelyDisabled);
    if (effectivelyDisabled) {
      this.#field?.classList.remove('is-pressing', 'is-bumping');
      if (this.#isOpen) {
        this.#closeMenu({ restoreFocus: false });
      }
    }
  }

  /** Restores the initial `value` attribute or `<option selected>` state on `<form>` reset. */
  formResetCallback(): void {
    this.#dirty = false;
    this.#pendingValue = null;
    this.#ensureDom();
    this.#mirrorOptions();
    this.resetTouched();
    this.syncValidity();
  }

  /** Restores persisted value from browser session/autofill state. */
  formStateRestoreCallback(state: string | File | FormData | null): void {
    if (typeof state === 'string') {
      this.value = state;
    }
  }

  protected override getFormControl(): FormControlElement | null {
    return this.#nativeSelect;
  }

  protected override getValidityAnchor(): HTMLElement | null {
    return this.#trigger;
  }

  protected override syncValidity(): void {
    super.syncValidity();
    const showInvalid = this.#trigger?.classList.contains('is-invalid') ?? false;
    this.#field?.classList.toggle('is-invalid', showInvalid);
    if (showInvalid && !this.#wasInvalid) {
      this.#triggerBump();
    }
    this.#wasInvalid = showInvalid;
  }

  protected override validateAttributes(): string | null {
    return validateSelectAttributes({
      multiple: this.hasAttribute('multiple'),
    });
  }

  #ensureDom(): void {
    if (this.#trigger) {
      return;
    }

    const existingControl = this.#root.querySelector<HTMLElement>('[part="control"]');
    let field = this.#root.querySelector<HTMLDivElement>('.field');
    let trigger =
      existingControl instanceof HTMLButtonElement
        ? existingControl
        : this.#root.querySelector<HTMLButtonElement>('button.control');

    if (!trigger) {
      trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.id = 'control';
      trigger.className = 'control';
      trigger.setAttribute('part', 'control');
    } else if (!trigger.id) {
      trigger.id = 'control';
    }
    trigger.type = 'button';
    trigger.classList.add('control');
    trigger.setAttribute('role', 'combobox');
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-controls', 'menu');

    let viewport = trigger.querySelector<HTMLSpanElement>('.value-viewport');
    let sizer = trigger.querySelector<HTMLSpanElement>('.sizer');
    let valueDisplay = trigger.querySelector<HTMLSpanElement>('.value');
    let chevron = trigger.querySelector<HTMLSpanElement>('.chevron');

    if (!viewport) {
      viewport = document.createElement('span');
      viewport.className = 'value-viewport';
      sizer = document.createElement('span');
      sizer.className = 'sizer';
      sizer.setAttribute('aria-hidden', 'true');
      valueDisplay = document.createElement('span');
      valueDisplay.className = 'value';
      viewport.append(sizer, valueDisplay);
    } else {
      if (!sizer) {
        sizer = document.createElement('span');
        sizer.className = 'sizer';
        sizer.setAttribute('aria-hidden', 'true');
        viewport.prepend(sizer);
      }
      if (!valueDisplay) {
        valueDisplay = document.createElement('span');
        valueDisplay.className = 'value';
        viewport.append(valueDisplay);
      }
    }

    if (!chevron) {
      chevron = document.createElement('span');
      chevron.className = 'chevron';
      chevron.setAttribute('aria-hidden', 'true');
      chevron.append(createInlineIconSvg('polyline', '6 9 12 15 18 9', '2.2'));
    }

    trigger.replaceChildren(viewport, chevron);

    if (!field) {
      field = document.createElement('div');
      field.className = 'field';
      field.setAttribute('part', 'field');
      const inner = document.createElement('span');
      inner.className = 'inner';
      inner.setAttribute('aria-hidden', 'true');
      field.append(inner, trigger);
    } else {
      if (!field.querySelector('.inner')) {
        const inner = document.createElement('span');
        inner.className = 'inner';
        inner.setAttribute('aria-hidden', 'true');
        field.prepend(inner);
      }
      if (trigger.parentElement !== field) {
        field.append(trigger);
      }
    }

    let menu = this.#root.querySelector<HTMLDivElement>('.menu');
    let list = menu?.querySelector<HTMLDivElement>('.list') ?? null;
    let glidePill = list?.querySelector<HTMLSpanElement>('.glide-pill') ?? null;

    if (!menu) {
      menu = document.createElement('div');
      menu.id = 'menu';
      menu.className = 'menu';
      menu.setAttribute('part', 'listbox');
    }
    if (supportsPopover) {
      menu.setAttribute('popover', 'manual');
    }
    menu.setAttribute('role', 'listbox');
    if (!menu.hasAttribute('aria-label')) {
      menu.setAttribute('aria-label', 'Options');
    }

    if (!list) {
      list = document.createElement('div');
      list.className = 'list';
      menu.replaceChildren(list);
    }
    if (!glidePill) {
      glidePill = document.createElement('span');
      glidePill.className = 'glide-pill';
      glidePill.setAttribute('aria-hidden', 'true');
      list.prepend(glidePill);
    }

    let nativeSelect = this.#root.querySelector<HTMLSelectElement>('select.native-select');
    if (!nativeSelect) {
      nativeSelect = document.createElement('select');
      nativeSelect.className = 'native-select';
      nativeSelect.hidden = true;
      nativeSelect.setAttribute('aria-hidden', 'true');
      nativeSelect.tabIndex = -1;
    }

    let slot = this.#root.querySelector<HTMLSlotElement>('slot');
    if (!slot) {
      slot = document.createElement('slot');
      slot.hidden = true;
    }

    // Replace existing DSD content cleanly without duplicating [part="control"].
    if (field.parentNode !== this.#root || menu.parentNode !== this.#root || nativeSelect.parentNode !== this.#root || slot.parentNode !== this.#root) {
      this.#root.replaceChildren(field, menu, nativeSelect, slot);
    }

    field.addEventListener('pointerdown', this.#handleFieldPointerDown);
    field.addEventListener('animationend', this.#handleFieldAnimationEnd);
    trigger.addEventListener('click', this.#handleTriggerClick);
    trigger.addEventListener('keydown', this.#handleTriggerKeyDown);
    trigger.addEventListener('blur', this.#handleTriggerBlur);
    slot.addEventListener('slotchange', this.#handleLightDomChange);

    this.#field = field;
    this.#trigger = trigger;
    this.#sizer = sizer;
    this.#valueDisplay = valueDisplay;
    this.#menu = menu;
    this.#list = list;
    this.#glidePill = glidePill;
    this.#nativeSelect = nativeSelect;
  }

  #syncAttributes(): void {
    const disabled = this.isEffectivelyDisabled();
    if (this.#trigger) {
      this.#trigger.disabled = disabled;
    }
    this.#field?.classList.toggle('is-disabled', disabled);
    if (this.#nativeSelect) {
      this.#nativeSelect.disabled = disabled;
      this.#nativeSelect.required = this.required;
      this.syncOptionalAttr(this.#nativeSelect, 'autocomplete', this.getAttribute('autocomplete'));
    }
  }

  #syncLabels(): void {
    if (!this.#trigger) {
      return;
    }
    this.syncAccessibleName(this.#root, this.#trigger);
    const label = this.#trigger.getAttribute('aria-label')?.trim() || 'Options';
    this.#menu?.setAttribute('aria-label', label);
  }

  #buildOptionRow(
    option: HTMLOptionElement,
    index: number,
    groupDisabled: boolean,
  ): OptionEntry {
    const value = option.hasAttribute('value') ? option.value : getOptionLabel(option);
    const label = getOptionLabel(option);
    const disabled = groupDisabled || option.disabled;
    const iconSource = findOptionIcon(option);

    const optEl = document.createElement('div');
    optEl.id = `opt-${index}`;
    optEl.className = 'option';
    optEl.setAttribute('role', 'option');
    optEl.setAttribute('aria-selected', 'false');
    if (disabled) {
      optEl.setAttribute('aria-disabled', 'true');
      optEl.classList.add('is-disabled');
    }

    if (iconSource) {
      const iconWrap = document.createElement('span');
      iconWrap.className = 'icon';
      iconWrap.setAttribute('aria-hidden', 'true');
      iconWrap.append(cloneIconNode(iconSource));
      optEl.append(iconWrap);
    }

    const labelEl = document.createElement('span');
    labelEl.className = 'option-label';
    labelEl.textContent = label;
    optEl.append(labelEl);

    const checkEl = document.createElement('span');
    checkEl.className = 'check';
    checkEl.setAttribute('aria-hidden', 'true');
    checkEl.append(createInlineIconSvg('polyline', '20 6 9 17 4 12', '2.6'));
    optEl.append(checkEl);

    const entry: OptionEntry = {
      index,
      value,
      label,
      disabled,
      isPlaceholder: value === '' && index === 0,
      iconSource,
      el: optEl,
    };

    optEl.addEventListener('pointerenter', () => {
      if (this.#isOpen && !entry.disabled) {
        this.#setActiveIndex(entry.index, false);
      }
    });
    optEl.addEventListener('pointerdown', (event) => {
      event.preventDefault();
    });
    optEl.addEventListener('click', () => {
      if (!entry.disabled) {
        this.#selectIndex(entry.index, { closeAfter: true, userInitiated: true });
      }
    });

    return entry;
  }

  #mirrorOptions(): void {
    if (!this.#nativeSelect || !this.#list || !this.#glidePill) {
      return;
    }

    const nativeNodes: Node[] = [];
    const listNodes: Node[] = [this.#glidePill];
    const entries: OptionEntry[] = [];
    let groupCounter = 0;

    for (const child of Array.from(this.children)) {
      if (child.tagName === 'OPTION') {
        const option = child as HTMLOptionElement;
        nativeNodes.push(createNativeOptionClone(option));
        const entry = this.#buildOptionRow(option, entries.length, false);
        entries.push(entry);
        listNodes.push(entry.el);
      } else if (child.tagName === 'OPTGROUP') {
        const optgroup = child as HTMLOptGroupElement;
        const nativeGroup = document.createElement('optgroup');
        nativeGroup.label = optgroup.label;
        nativeGroup.disabled = optgroup.disabled;

        const groupEl = document.createElement('div');
        groupEl.className = 'group';
        groupEl.setAttribute('role', 'group');

        const groupLabel = document.createElement('div');
        groupLabel.className = 'group-label';
        groupLabel.id = `grp-${groupCounter}`;
        groupCounter += 1;
        groupLabel.textContent = optgroup.label;
        groupEl.setAttribute('aria-labelledby', groupLabel.id);
        groupEl.append(groupLabel);

        for (const subChild of Array.from(optgroup.children)) {
          if (subChild.tagName === 'OPTION') {
            const option = subChild as HTMLOptionElement;
            nativeGroup.append(createNativeOptionClone(option));
            const entry = this.#buildOptionRow(option, entries.length, optgroup.disabled);
            entries.push(entry);
            groupEl.append(entry.el);
          }
        }

        nativeNodes.push(nativeGroup);
        listNodes.push(groupEl);
      }
    }

    this.#entries = entries;
    this.#nativeSelect.replaceChildren(...nativeNodes);
    this.#list.replaceChildren(...listNodes);

    if (this.#dirty && this.#pendingValue !== null) {
      this.#nativeSelect.value = this.#pendingValue;
    } else {
      const attrValue = this.getAttribute('value');
      if (attrValue !== null) {
        this.#nativeSelect.value = attrValue;
      }
    }

    this.#selectedIndex = this.#nativeSelect.selectedIndex;
    this.#updateSizer();
    this.#renderSelectedValue(false);

    if (this.#isOpen) {
      const fallbackActive = this.#findNearestEnabledIndex(
        this.#selectedIndex >= 0 ? this.#selectedIndex : 0,
        1,
      );
      this.#activeIndex = fallbackActive;
      this.#updateActiveClasses();
      this.#updateGlidePill(true);
    }

    this.internals?.setFormValue(this.#nativeSelect.value);
    this.syncValidity();
  }

  #updateSizer(): void {
    if (!this.#sizer) {
      return;
    }
    let longest = '';
    let hasAnyIcon = false;
    for (const entry of this.#entries) {
      if (entry.label.length > longest.length) {
        longest = entry.label;
      }
      if (entry.iconSource) {
        hasAnyIcon = true;
      }
    }

    const parts: Node[] = [];
    if (hasAnyIcon) {
      const spacer = document.createElement('span');
      spacer.className = 'icon-spacer';
      parts.push(spacer);
    }
    const text = document.createElement('span');
    text.textContent = longest;
    parts.push(text);
    this.#sizer.replaceChildren(...parts);
  }

  #renderSelectedValue(animate: boolean): void {
    if (!this.#valueDisplay) {
      return;
    }
    const current = this.#entries[this.#selectedIndex] ?? null;
    this.#valueDisplay.classList.toggle('is-placeholder', Boolean(current?.isPlaceholder));

    const nodes: Node[] = [];
    if (current?.iconSource) {
      const iconWrap = document.createElement('span');
      iconWrap.className = 'icon';
      iconWrap.setAttribute('aria-hidden', 'true');
      iconWrap.append(cloneIconNode(current.iconSource));
      nodes.push(iconWrap);
    }

    const textEl = document.createElement('span');
    textEl.className = 'value-text';
    textEl.textContent = current?.label ?? '';
    nodes.push(textEl);
    this.#valueDisplay.replaceChildren(...nodes);

    for (const entry of this.#entries) {
      entry.el.setAttribute('aria-selected', entry.index === this.#selectedIndex ? 'true' : 'false');
    }

    if (animate && !this.#isReducedMotion()) {
      this.#valueDisplay.classList.remove('is-swapping');
      void this.#valueDisplay.offsetWidth;
      this.#valueDisplay.classList.add('is-swapping');
    }
  }

  #findNearestEnabledIndex(start: number, direction: 1 | -1): number {
    if (this.#entries.length === 0) {
      return -1;
    }
    const clampedStart = Math.max(0, Math.min(this.#entries.length - 1, start));
    for (let i = clampedStart; i >= 0 && i < this.#entries.length; i += direction) {
      if (!this.#entries[i]?.disabled) {
        return i;
      }
    }
    for (let i = clampedStart; i >= 0 && i < this.#entries.length; i -= direction) {
      if (!this.#entries[i]?.disabled) {
        return i;
      }
    }
    return -1;
  }

  #moveActive(delta: 1 | -1): void {
    if (this.#entries.length === 0) {
      return;
    }
    let idx = this.#activeIndex + delta;
    while (idx >= 0 && idx < this.#entries.length) {
      if (!this.#entries[idx]?.disabled) {
        this.#setActiveIndex(idx, true);
        return;
      }
      idx += delta;
    }
  }

  #updateActiveClasses(): void {
    for (const entry of this.#entries) {
      entry.el.classList.toggle('is-active', entry.index === this.#activeIndex);
    }
    const active = this.#entries[this.#activeIndex];
    if (this.#isOpen && active && !active.disabled) {
      this.#trigger?.setAttribute('aria-activedescendant', active.el.id);
    } else {
      this.#trigger?.removeAttribute('aria-activedescendant');
    }
  }

  #setActiveIndex(idx: number, scroll: boolean): void {
    const entry = this.#entries[idx];
    if (!entry || entry.disabled) {
      return;
    }
    this.#activeIndex = idx;
    this.#updateActiveClasses();
    if (scroll) {
      entry.el.scrollIntoView({ block: 'nearest' });
    }
    this.#updateGlidePill(false);
  }

  #updateGlidePill(instant: boolean): void {
    if (!this.#glidePill) {
      return;
    }
    const active = this.#entries[this.#activeIndex];
    if (!active || active.disabled) {
      this.#glidePill.classList.remove('is-visible');
      return;
    }
    if (instant) {
      this.#glidePill.classList.add('is-instant');
    } else {
      this.#glidePill.classList.remove('is-instant');
    }
    this.#glidePill.style.transform = `translateY(${active.el.offsetTop}px)`;
    this.#glidePill.style.height = `${active.el.offsetHeight}px`;
    this.#glidePill.classList.add('is-visible');
    if (instant) {
      void this.#glidePill.offsetWidth;
      this.#glidePill.classList.remove('is-instant');
    }
  }

  #positionMenu(): void {
    if (!this.#field || !this.#menu) {
      return;
    }
    const gap = 6;
    const rect = this.#field.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const viewportPad = 12;
    const spaceBelow = viewportH - rect.bottom - viewportPad;
    const spaceAbove = rect.top - viewportPad;
    const desiredMax = Math.min(280, Math.max(140, Math.max(spaceBelow, spaceAbove)));

    const placeTop = spaceBelow < 180 && spaceAbove > spaceBelow;
    this.#menu.dataset.placement = placeTop ? 'top' : 'bottom';

    const available = Math.max(110, (placeTop ? spaceAbove : spaceBelow) - gap);
    const maxH = Math.min(desiredMax, available);

    this.#menu.style.minWidth = `${Math.round(rect.width)}px`;
    this.#menu.style.maxWidth = `${Math.round(Math.max(rect.width, viewportW - 16))}px`;
    this.#menu.style.maxHeight = `${Math.round(maxH)}px`;

    const menuWidth = Math.max(rect.width, this.#menu.offsetWidth);
    const isRtl = getComputedStyle(this).direction === 'rtl';
    if (isRtl) {
      this.#menu.style.left = 'auto';
      this.#menu.style.right = `${Math.round(Math.max(8, Math.min(viewportW - menuWidth - 8, viewportW - rect.right)))}px`;
    } else {
      this.#menu.style.right = 'auto';
      this.#menu.style.left = `${Math.round(Math.max(8, Math.min(viewportW - menuWidth - 8, rect.left)))}px`;
    }

    if (placeTop) {
      this.#menu.style.top = 'auto';
      this.#menu.style.bottom = `${Math.round(viewportH - rect.top + gap)}px`;
    } else {
      this.#menu.style.bottom = 'auto';
      this.#menu.style.top = `${Math.round(rect.bottom + gap)}px`;
    }
  }

  #finishHide(): void {
    if (!this.#menu) {
      return;
    }
    this.#menu.classList.remove('is-closing');
    if (supportsPopover) {
      try {
        if (this.#menu.matches(':popover-open')) {
          this.#menu.hidePopover();
        }
      } catch {
        // Ignore if already removed from top layer.
      }
    } else {
      this.#menu.classList.remove('is-fallback-open');
    }
  }

  #openMenu(): void {
    if (this.isEffectivelyDisabled() || this.#isOpen || !this.#menu || !this.#field || !this.#trigger) {
      return;
    }

    if (activeOpenSelect && activeOpenSelect !== this) {
      activeOpenSelect.#closeMenu({ restoreFocus: false });
    }
    activeOpenSelect = this;

    if (this.#closeTimer !== null) {
      window.clearTimeout(this.#closeTimer);
      this.#closeTimer = null;
    }
    this.#menu.classList.remove('is-closing');

    this.#positionMenu();
    if (supportsPopover) {
      try {
        if (!this.#menu.matches(':popover-open')) {
          this.#menu.showPopover();
        }
      } catch {
        this.#menu.classList.add('is-fallback-open');
      }
    } else {
      this.#menu.classList.add('is-fallback-open');
    }

    const startIdx = this.#selectedIndex >= 0 ? this.#selectedIndex : 0;
    this.#activeIndex = this.#findNearestEnabledIndex(startIdx, 1);

    // Measure after top-layer promotion so menu width and glide-pill land cleanly.
    this.#positionMenu();
    this.#isOpen = true;
    this.#updateActiveClasses();
    const active = this.#entries[this.#activeIndex];
    if (active && !active.disabled) {
      active.el.scrollIntoView({ block: 'nearest' });
    }
    this.#updateGlidePill(true);

    void this.#menu.offsetWidth;
    this.#field.classList.add('is-open');
    this.#menu.classList.add('is-open');
    this.#trigger.setAttribute('aria-expanded', 'true');
    // Ensure macOS WebKit focuses the combobox button on mouse or external <label> clicks.
    this.#trigger.focus();
    this.#attachGlobalListeners();
  }

  #closeMenu({ restoreFocus }: { restoreFocus: boolean }): void {
    if (!this.#isOpen || !this.#menu || !this.#field || !this.#trigger) {
      return;
    }

    this.#isOpen = false;
    if (activeOpenSelect === this) {
      activeOpenSelect = null;
    }
    this.#detachGlobalListeners();
    this.#field.classList.remove('is-open');
    this.#trigger.setAttribute('aria-expanded', 'false');
    this.#trigger.removeAttribute('aria-activedescendant');
    this.#menu.classList.remove('is-open');

    if (this.#isReducedMotion()) {
      this.#finishHide();
    } else {
      this.#menu.classList.add('is-closing');
      const wait = Math.max(120, this.#getTransitionMs() * 1.4);
      this.#closeTimer = window.setTimeout(() => {
        this.#closeTimer = null;
        this.#finishHide();
      }, wait);
    }

    if (restoreFocus) {
      this.#trigger.focus();
    }
  }

  #selectIndex(
    idx: number,
    { closeAfter, userInitiated }: { closeAfter: boolean; userInitiated: boolean },
  ): void {
    const entry = this.#entries[idx];
    if (!entry || entry.disabled || !this.#nativeSelect) {
      return;
    }

    const changed = idx !== this.#selectedIndex;
    this.#selectedIndex = idx;
    this.#dirty = true;
    this.#pendingValue = entry.value;
    this.#nativeSelect.selectedIndex = idx;
    this.internals?.setFormValue(this.#nativeSelect.value);
    this.#renderSelectedValue(changed);

    if (userInitiated) {
      this.markTouched();
    }
    this.syncValidity();

    if (changed && userInitiated) {
      this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      this.dispatchChange();
    }

    if (closeAfter) {
      this.#closeMenu({ restoreFocus: userInitiated });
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

  #getTransitionMs(): number {
    if (typeof window === 'undefined' || this.#isReducedMotion()) {
      return 0;
    }
    const raw = getComputedStyle(this).getPropertyValue('--peg-transition-duration').trim();
    if (raw.endsWith('ms')) {
      return Number.parseFloat(raw) || 0;
    }
    if (raw.endsWith('s')) {
      return (Number.parseFloat(raw) || 0) * 1000;
    }
    return 120;
  }

  #triggerBump(): void {
    if (!this.#field || this.isEffectivelyDisabled() || this.#isReducedMotion()) {
      return;
    }
    // Force reflow so repeated invalid submits cleanly restart the bump animation.
    this.#field.classList.remove('is-bumping');
    void this.#field.offsetWidth;
    this.#field.classList.add('is-bumping');
  }

  #attachGlobalListeners(): void {
    if (this.#globalListenersAttached) {
      return;
    }
    this.#globalListenersAttached = true;
    document.addEventListener('pointerdown', this.#handleOutsidePointerDown);
    window.addEventListener('resize', this.#handleWindowResize);
    window.addEventListener('scroll', this.#handleWindowScroll, true);
    window.addEventListener('pointerup', this.#clearPressing);
    window.addEventListener('pointercancel', this.#clearPressing);
  }

  #detachGlobalListeners(): void {
    if (!this.#globalListenersAttached) {
      return;
    }
    this.#globalListenersAttached = false;
    document.removeEventListener('pointerdown', this.#handleOutsidePointerDown);
    window.removeEventListener('resize', this.#handleWindowResize);
    window.removeEventListener('scroll', this.#handleWindowScroll, true);
    window.removeEventListener('pointerup', this.#clearPressing);
    window.removeEventListener('pointercancel', this.#clearPressing);
  }

  #clearTimers(): void {
    if (this.#closeTimer !== null) {
      window.clearTimeout(this.#closeTimer);
      this.#closeTimer = null;
    }
    if (this.#typeTimer !== null) {
      window.clearTimeout(this.#typeTimer);
      this.#typeTimer = null;
    }
  }

  #observeLightDom(): void {
    if (this.#observer || typeof MutationObserver === 'undefined') {
      return;
    }
    this.#observer = new MutationObserver(this.#handleLightDomChange);
    this.#observer.observe(this, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['value', 'label', 'disabled', 'selected', 'slot', 'style', 'class'],
    });
  }

  #handleLightDomChange = (): void => {
    this.#mirrorOptions();
  };

  #handleFieldPointerDown = (event: PointerEvent): void => {
    if (this.isEffectivelyDisabled() || (event.button !== 0 && event.pointerType === 'mouse')) {
      return;
    }
    if (!this.#isReducedMotion()) {
      this.#field?.classList.add('is-pressing');
      window.addEventListener('pointerup', this.#clearPressing, { once: true });
      window.addEventListener('pointercancel', this.#clearPressing, { once: true });
    }
  };

  #clearPressing = (): void => {
    this.#field?.classList.remove('is-pressing');
  };

  #handleFieldAnimationEnd = (event: AnimationEvent): void => {
    if (event.animationName === 'peg-bump') {
      this.#field?.classList.remove('is-bumping');
    }
  };

  #handleTriggerClick = (): void => {
    if (this.isEffectivelyDisabled()) {
      return;
    }
    if (this.#isOpen) {
      this.#closeMenu({ restoreFocus: false });
    } else {
      this.#openMenu();
    }
  };

  #handleTriggerBlur = (): void => {
    if (!this.#isOpen) {
      this.markTouched();
      this.syncValidity();
    }
  };

  #handleOutsidePointerDown = (event: PointerEvent): void => {
    if (!this.#isOpen) {
      return;
    }
    if (!event.composedPath().includes(this)) {
      this.#closeMenu({ restoreFocus: false });
      this.markTouched();
      this.syncValidity();
    }
  };

  #handleWindowResize = (): void => {
    if (this.#isOpen) {
      this.#positionMenu();
    }
  };

  #handleWindowScroll = (event: Event): void => {
    if (!this.#isOpen || !this.#field) {
      return;
    }
    if (this.#menu && event.composedPath().includes(this.#menu)) {
      return;
    }
    const rect = this.#field.getBoundingClientRect();
    if (rect.bottom <= 0 || rect.top >= window.innerHeight) {
      this.#closeMenu({ restoreFocus: false });
    } else {
      this.#positionMenu();
    }
  };

  #handleTriggerKeyDown = (event: KeyboardEvent): void => {
    if (this.isEffectivelyDisabled()) {
      return;
    }

    switch (event.key) {
      case 'Escape':
        if (this.#isOpen) {
          event.preventDefault();
          this.#closeMenu({ restoreFocus: true });
        }
        return;
      case 'Tab':
        if (this.#isOpen) {
          this.#closeMenu({ restoreFocus: false });
        }
        return;
      case 'ArrowDown':
        event.preventDefault();
        if (!this.#isOpen) {
          this.#openMenu();
        } else {
          this.#moveActive(1);
        }
        return;
      case 'ArrowUp':
        event.preventDefault();
        if (!this.#isOpen) {
          this.#openMenu();
        } else {
          this.#moveActive(-1);
        }
        return;
      case 'Home':
        if (this.#isOpen) {
          event.preventDefault();
          const first = this.#findNearestEnabledIndex(0, 1);
          if (first >= 0) {
            this.#setActiveIndex(first, true);
          }
        }
        return;
      case 'End':
        if (this.#isOpen) {
          event.preventDefault();
          const last = this.#findNearestEnabledIndex(this.#entries.length - 1, -1);
          if (last >= 0) {
            this.#setActiveIndex(last, true);
          }
        }
        return;
      case 'Enter':
      case ' ':
        event.preventDefault();
        if (!this.#isOpen) {
          this.#openMenu();
        } else if (this.#activeIndex >= 0) {
          this.#selectIndex(this.#activeIndex, { closeAfter: true, userInitiated: true });
        }
        return;
      default:
        break;
    }

    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      this.#typeBuffer += event.key.toLowerCase();
      if (this.#typeTimer !== null) {
        window.clearTimeout(this.#typeTimer);
      }
      this.#typeTimer = window.setTimeout(() => {
        this.#typeBuffer = '';
        this.#typeTimer = null;
      }, 500);

      const match = this.#entries.find(
        (entry) => !entry.disabled && entry.label.toLowerCase().startsWith(this.#typeBuffer),
      );
      if (match) {
        if (this.#isOpen) {
          this.#setActiveIndex(match.index, true);
        } else {
          this.#selectIndex(match.index, { closeAfter: false, userInitiated: true });
        }
      }
    }
  };
}

defineElement('peg-select', PegSelect);

declare global {
  interface HTMLElementTagNameMap {
    'peg-select': PegSelect;
  }
}
