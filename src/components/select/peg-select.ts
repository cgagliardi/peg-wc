import {
  createEl,
  createStyleSheet,
  createSvg,
  defineElement,
} from '../../base/peg-element.ts';
import { type FormControlElement, PegFormElement } from '../../base/peg-form-element.ts';
import {
  PopoverController,
  popoverStyles,
  positionAnchoredPopover,
  supportsPopover,
} from '../../base/peg-popover.ts';
import { validateSelectAttributes } from './select-validators.ts';
import selectCss from './peg-select.css';

const styles = createStyleSheet(selectCss);

interface OptionEntry {
  index: number;
  value: string;
  label: string;
  disabled: boolean;
  isPlaceholder: boolean;
  iconSource: Element | null;
  el: HTMLDivElement;
}

const createChevronIcon = (): SVGSVGElement =>
  createSvg([['polyline', { points: '6 9 12 15 18 9' }]], '2.2');

const createCheckIcon = (): SVGSVGElement =>
  createSvg([['polyline', { points: '20 6 9 17 4 12' }]], '2.6');

let selectTemplate: HTMLTemplateElement | null = null;

function getSelectTemplate(): HTMLTemplateElement {
  if (!selectTemplate) {
    selectTemplate = document.createElement('template');
    selectTemplate.innerHTML =
      '<div class="field" part="field">' +
        '<span class="inner" aria-hidden="true"></span>' +
        '<button type="button" id="control" class="control" part="control" role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-controls="menu">' +
          '<span class="value-viewport">' +
            '<span class="sizer" aria-hidden="true"></span>' +
            '<span class="value"></span>' +
          '</span>' +
          '<span class="chevron" aria-hidden="true"></span>' +
        '</button>' +
      '</div>' +
      '<div id="menu" class="menu peg-popover" part="listbox" role="listbox" aria-label="Options">' +
        '<div class="list"><span class="glide-pill" aria-hidden="true"></span></div>' +
      '</div>' +
      '<select class="native-select" hidden aria-hidden="true" tabindex="-1"></select>' +
      '<slot hidden></slot>';
  }
  return selectTemplate;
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
    'aria-labelledby',
    'aria-describedby',
  ] as const;

  readonly #root: ShadowRoot;
  readonly #popover: PopoverController;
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
  #typeBuffer = '';
  #typeTimer: number | null = null;

  constructor() {
    super();
    this.#root = this.attachShadowRoot([popoverStyles, styles]);
    this.#popover = new PopoverController(this, {
      onOutsidePointerDown: () => {
        this.#closeMenu({ restoreFocus: false });
        if (this.#dirty) {
          this.markTouched();
          this.syncValidity();
        }
      },
      onResize: () => this.#positionMenu(),
      onScrollOutside: () => this.#closeMenu({ restoreFocus: false }),
      onCloseFromRegistry: () => this.#closeMenu({ restoreFocus: false }),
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
    this.#initLabels();
  }

  disconnectedCallback(): void {
    this.#observer?.disconnect();
    this.#observer = null;
    this.#popover.destroy(this.#menu);
    if (this.#typeTimer !== null) {
      window.clearTimeout(this.#typeTimer);
      this.#typeTimer = null;
    }
    window.removeEventListener('pointerup', this.#clearPressing);
    window.removeEventListener('pointercancel', this.#clearPressing);
    this.#field?.classList.remove('is-open', 'is-pressing');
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
    if (this.isEffectivelyDisabled() && this.#popover.isOpen) {
      this.#closeMenu({ restoreFocus: false });
    }
    this.syncValidity();
    if (name === 'aria-label' || name === 'aria-labelledby' || name === 'aria-describedby') {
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
      this.#field?.classList.remove('is-pressing');
      if (this.#popover.isOpen) {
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

  protected override getBumpTarget(): HTMLElement | null {
    return this.#field;
  }

  protected override syncValidity(): void {
    super.syncValidity();
    const showInvalid = this.#trigger?.classList.contains('is-invalid') ?? false;
    this.#field?.classList.toggle('is-invalid', showInvalid);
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

    let field = this.#root.querySelector<HTMLDivElement>('.field');
    let trigger = this.#root.querySelector<HTMLButtonElement>('[part="control"]');
    let menu = this.#root.querySelector<HTMLDivElement>('.menu');
    let nativeSelect = this.#root.querySelector<HTMLSelectElement>('select.native-select');
    let slot = this.#root.querySelector<HTMLSlotElement>('slot');

    if (!field && !trigger && !menu) {
      this.#root.replaceChildren(getSelectTemplate().content.cloneNode(true));
      field = this.#root.querySelector<HTMLDivElement>('.field')!;
      trigger = this.#root.querySelector<HTMLButtonElement>('#control')!;
      menu = this.#root.querySelector<HTMLDivElement>('#menu')!;
      nativeSelect = this.#root.querySelector<HTMLSelectElement>('select.native-select')!;
      slot = this.#root.querySelector<HTMLSlotElement>('slot')!;
      trigger.querySelector('.chevron')!.append(createChevronIcon());
    } else {
      trigger =
        trigger instanceof HTMLButtonElement
          ? trigger
          : createEl('button', { type: 'button', id: 'control', class: 'control', part: 'control' });
      trigger.id = trigger.id || 'control';
      trigger.type = 'button';
      trigger.classList.add('control');
      trigger.setAttribute('role', 'combobox');
      trigger.setAttribute('aria-haspopup', 'listbox');
      trigger.setAttribute('aria-expanded', 'false');
      trigger.setAttribute('aria-controls', 'menu');

      let viewport = trigger.querySelector<HTMLSpanElement>('.value-viewport');
      if (!viewport) {
        viewport = createEl(
          'span',
          { class: 'value-viewport' },
          createEl('span', { class: 'sizer', 'aria-hidden': 'true' }),
          createEl('span', { class: 'value' }),
        );
      } else {
        if (!viewport.querySelector('.sizer')) {
          viewport.prepend(createEl('span', { class: 'sizer', 'aria-hidden': 'true' }));
        }
        if (!viewport.querySelector('.value')) {
          viewport.append(createEl('span', { class: 'value' }));
        }
      }
      const chevron =
        trigger.querySelector<HTMLSpanElement>('.chevron') ??
        createEl('span', { class: 'chevron', 'aria-hidden': 'true' }, createChevronIcon());
      trigger.replaceChildren(viewport, chevron);

      if (!field) {
        field = createEl(
          'div',
          { class: 'field', part: 'field' },
          createEl('span', { class: 'inner', 'aria-hidden': 'true' }),
          trigger,
        );
      } else {
        if (!field.querySelector('.inner')) {
          field.prepend(createEl('span', { class: 'inner', 'aria-hidden': 'true' }));
        }
        if (trigger.parentElement !== field) {
          field.append(trigger);
        }
      }

      if (!menu) {
        menu = createEl('div', { id: 'menu', class: 'menu', part: 'listbox' });
      }
      menu.classList.add('peg-popover');
      menu.setAttribute('role', 'listbox');
      if (!menu.hasAttribute('aria-label')) {
        menu.setAttribute('aria-label', 'Options');
      }
      let list = menu.querySelector<HTMLDivElement>('.list');
      if (!list) {
        list = createEl('div', { class: 'list' });
        menu.replaceChildren(list);
      }
      if (!list.querySelector('.glide-pill')) {
        list.prepend(createEl('span', { class: 'glide-pill', 'aria-hidden': 'true' }));
      }
      if (!nativeSelect) {
        nativeSelect = createEl('select', {
          class: 'native-select',
          hidden: true,
          'aria-hidden': 'true',
          tabindex: '-1',
        });
      }
      if (!slot) {
        slot = createEl('slot', { hidden: true });
      }
      if (
        field.parentNode !== this.#root ||
        menu.parentNode !== this.#root ||
        nativeSelect.parentNode !== this.#root ||
        slot.parentNode !== this.#root
      ) {
        this.#root.replaceChildren(field, menu, nativeSelect, slot);
      }
    }

    if (supportsPopover && menu) {
      menu.setAttribute('popover', 'manual');
    }

    const sizer = trigger.querySelector<HTMLSpanElement>('.sizer')!;
    const valueDisplay = trigger.querySelector<HTMLSpanElement>('.value')!;
    const list = menu!.querySelector<HTMLDivElement>('.list')!;
    const glidePill = list.querySelector<HTMLSpanElement>('.glide-pill')!;

    field!.addEventListener('pointerdown', this.#handleFieldPointerDown);
    trigger.addEventListener('click', this.#handleTriggerClick);
    trigger.addEventListener('keydown', this.#handleTriggerKeyDown);
    trigger.addEventListener('blur', this.#handleTriggerBlur);
    slot!.addEventListener('slotchange', this.#handleLightDomChange);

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

  #initLabels(): void {
    if (!this.#trigger) {
      return;
    }
    this.#syncLabels();
    queueMicrotask(() => {
      if (this.isConnected && this.#trigger) {
        this.#syncLabels();
      }
    });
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

    const optEl = createEl('div', {
      id: `opt-${index}`,
      class: disabled ? 'option is-disabled' : 'option',
      role: 'option',
      'aria-selected': 'false',
      'aria-disabled': disabled ? 'true' : null,
    });

    if (iconSource) {
      optEl.append(createEl('span', { class: 'icon', 'aria-hidden': 'true' }, cloneIconNode(iconSource)));
    }
    optEl.append(
      createEl('span', { class: 'option-label' }, label),
      createEl('span', { class: 'check', 'aria-hidden': 'true' }, createCheckIcon()),
    );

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
      if (this.#popover.isOpen && !entry.disabled) {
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
        const nativeGroup = createEl('optgroup', {
          label: optgroup.label,
          disabled: optgroup.disabled,
        });

        const groupLabelId = `grp-${groupCounter}`;
        groupCounter += 1;
        const groupEl = createEl(
          'div',
          { class: 'group', role: 'group', 'aria-labelledby': groupLabelId },
          createEl('div', { class: 'group-label', id: groupLabelId }, optgroup.label),
        );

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

    if (this.#popover.isOpen) {
      this.#activeIndex = this.#findNearestEnabledIndex(
        this.#selectedIndex >= 0 ? this.#selectedIndex : 0,
        1,
      );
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
      parts.push(createEl('span', { class: 'icon-spacer' }));
    }
    parts.push(createEl('span', undefined, longest));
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
      nodes.push(
        createEl('span', { class: 'icon', 'aria-hidden': 'true' }, cloneIconNode(current.iconSource)),
      );
    }
    nodes.push(createEl('span', { class: 'value-text' }, current?.label ?? ''));
    this.#valueDisplay.replaceChildren(...nodes);

    for (const entry of this.#entries) {
      entry.el.setAttribute('aria-selected', entry.index === this.#selectedIndex ? 'true' : 'false');
    }

    if (animate && !this.isReducedMotion()) {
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
    if (this.#popover.isOpen && active && !active.disabled) {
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
    this.#glidePill.classList.toggle('is-instant', instant);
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
    positionAnchoredPopover(this.#field, this.#menu, this, {
      gap: 6,
      minSpaceBelow: 180,
      maxHeight: 280,
    });
  }

  #openMenu(): void {
    if (this.isEffectivelyDisabled() || this.#popover.isOpen || !this.#menu || !this.#field || !this.#trigger) {
      return;
    }

    this.#positionMenu();
    this.#popover.open(this.#menu);

    const startIdx = this.#selectedIndex >= 0 ? this.#selectedIndex : 0;
    this.#activeIndex = this.#findNearestEnabledIndex(startIdx, 1);

    // Measure after top-layer promotion so menu width and glide-pill land cleanly.
    this.#positionMenu();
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
  }

  #closeMenu({ restoreFocus }: { restoreFocus: boolean }): void {
    if (!this.#popover.isOpen || !this.#menu || !this.#field || !this.#trigger) {
      return;
    }

    this.#popover.close(this.#menu);
    this.#field.classList.remove('is-open');
    this.#trigger.setAttribute('aria-expanded', 'false');
    this.#trigger.removeAttribute('aria-activedescendant');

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
    if (!this.isReducedMotion()) {
      this.#field?.classList.add('is-pressing');
      window.addEventListener('pointerup', this.#clearPressing, { once: true });
      window.addEventListener('pointercancel', this.#clearPressing, { once: true });
    }
  };

  #clearPressing = (): void => {
    this.#field?.classList.remove('is-pressing');
  };

  #handleTriggerClick = (): void => {
    if (this.isEffectivelyDisabled()) {
      return;
    }
    if (this.#popover.isOpen) {
      this.#closeMenu({ restoreFocus: false });
    } else {
      this.#openMenu();
    }
  };

  #handleTriggerBlur = (): void => {
    if (!this.#popover.isOpen && this.#dirty) {
      this.markTouched();
      this.syncValidity();
    }
  };

  #handleTypeAhead(key: string): void {
    const ch = key.toLocaleLowerCase();
    this.#typeBuffer += ch;
    if (this.#typeTimer !== null) {
      window.clearTimeout(this.#typeTimer);
    }
    this.#typeTimer = window.setTimeout(() => {
      this.#typeBuffer = '';
      this.#typeTimer = null;
    }, 500);

    const repeatedSingle =
      this.#typeBuffer.length > 1 && [...this.#typeBuffer].every((c) => c === ch);
    const query = repeatedSingle ? ch : this.#typeBuffer;
    const enabled = this.#entries.filter((entry) => !entry.disabled);
    if (enabled.length === 0) {
      return;
    }

    let match: OptionEntry | undefined;
    if (repeatedSingle) {
      const currentIdx = this.#popover.isOpen ? this.#activeIndex : this.#selectedIndex;
      const startPos = enabled.findIndex((entry) => entry.index === currentIdx);
      for (let step = 1; step <= enabled.length; step += 1) {
        const candidate = enabled[(startPos + step) % enabled.length]!;
        if (candidate.label.toLocaleLowerCase().startsWith(query)) {
          match = candidate;
          break;
        }
      }
    } else {
      match = enabled.find((entry) => entry.label.toLocaleLowerCase().startsWith(query));
    }

    if (match) {
      if (this.#popover.isOpen) {
        this.#setActiveIndex(match.index, true);
      } else {
        this.#selectIndex(match.index, { closeAfter: false, userInitiated: true });
      }
    }
  }

  #handleTriggerKeyDown = (event: KeyboardEvent): void => {
    if (this.isEffectivelyDisabled()) {
      return;
    }

    switch (event.key) {
      case 'Escape':
        if (this.#popover.isOpen) {
          event.preventDefault();
          this.#closeMenu({ restoreFocus: true });
        }
        return;
      case 'Tab':
        if (this.#popover.isOpen) {
          this.#closeMenu({ restoreFocus: false });
        }
        return;
      case 'ArrowDown':
        event.preventDefault();
        if (!this.#popover.isOpen) {
          this.#openMenu();
        } else {
          this.#moveActive(1);
        }
        return;
      case 'ArrowUp':
        event.preventDefault();
        if (!this.#popover.isOpen) {
          this.#openMenu();
        } else {
          this.#moveActive(-1);
        }
        return;
      case 'Home':
        if (this.#popover.isOpen) {
          event.preventDefault();
          const first = this.#findNearestEnabledIndex(0, 1);
          if (first >= 0) {
            this.#setActiveIndex(first, true);
          }
        }
        return;
      case 'End':
        if (this.#popover.isOpen) {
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
        if (!this.#popover.isOpen) {
          this.#openMenu();
        } else if (this.#activeIndex >= 0) {
          this.#selectIndex(this.#activeIndex, { closeAfter: true, userInitiated: true });
        }
        return;
      default:
        break;
    }

    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      this.#handleTypeAhead(event.key);
    }
  };
}

defineElement('peg-select', PegSelect);

declare global {
  interface HTMLElementTagNameMap {
    'peg-select': PegSelect;
  }
}
