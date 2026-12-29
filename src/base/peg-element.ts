/**
 * Creates a constructable `CSSStyleSheet` shared across all instances of a component class.
 */
export function createStyleSheet(cssText: string): CSSStyleSheet {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(cssText);
  return sheet;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
let noTransitionSheet: CSSStyleSheet | null = null;
const activeBumps = new WeakMap<HTMLElement, Animation>();

function getNoTransitionSheet(): CSSStyleSheet {
  if (!noTransitionSheet) {
    noTransitionSheet = createStyleSheet('*, *::before, *::after { transition: none !important; }');
  }
  return noTransitionSheet;
}

/**
 * Safely defines a custom element once in browser environments.
 */
export function defineElement(tagName: string, ctor: CustomElementConstructor): void {
  if (typeof customElements !== 'undefined' && !customElements.get(tagName)) {
    customElements.define(tagName, ctor);
  }
}

/** Returns whether `slot` has any assigned elements or non-whitespace text nodes. */
export function hasSlottedNodes(slot: HTMLSlotElement | null): boolean {
  return (slot?.assignedNodes({ flatten: true }) ?? []).some(
    (node) =>
      node.nodeType === Node.ELEMENT_NODE ||
      (node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim().length > 0),
  );
}

/** Adds or removes a guarded `ElementInternals` custom state token. */
export function syncCustomState(
  internals: ElementInternals | null,
  state: string,
  active: boolean,
): void {
  if (internals && 'states' in internals && internals.states) {
    if (active) {
      internals.states.add(state);
    } else {
      internals.states.delete(state);
    }
  }
}

/** Returns `true` when reduced motion is active via media query or `--peg-transition-duration: 0s`. */
export function isElementReducedMotion(el: HTMLElement): boolean {
  if (typeof window === 'undefined') {
    return true;
  }
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    return true;
  }
  const duration = getComputedStyle(el).getPropertyValue('--peg-transition-duration').trim();
  return duration === '0s' || duration === '0ms' || duration === '0';
}

/** Parses `--peg-transition-duration` in milliseconds for JS animations/timers. */
export function getElementTransitionMs(el: HTMLElement, fallback = 120): number {
  if (typeof window === 'undefined' || isElementReducedMotion(el)) {
    return 0;
  }
  const raw = getComputedStyle(el).getPropertyValue('--peg-transition-duration').trim();
  if (raw.endsWith('ms')) {
    return Number.parseFloat(raw) || 0;
  }
  if (raw.endsWith('s')) {
    return (Number.parseFloat(raw) || 0) * 1000;
  }
  return fallback;
}

/** Creates an HTML element with optional attributes and child nodes. */
export function createEl<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs?: Record<string, string | boolean | null | undefined>,
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      if (value === null || value === undefined || value === false) {
        continue;
      }
      el.setAttribute(key, value === true ? '' : value);
    }
  }
  if (children.length > 0) {
    el.append(...children);
  }
  return el;
}

/** Creates a decorative stroke-based `24x24` SVG icon element (`aria-hidden="true"`). */
export function createSvg(
  children: ReadonlyArray<readonly [string, Record<string, string>]>,
  strokeWidth = '1.9',
  viewBox = '0 0 24 24',
): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', strokeWidth);
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  for (const [tag, attrs] of children) {
    const child = document.createElementNS(SVG_NS, tag);
    for (const [key, val] of Object.entries(attrs)) {
      child.setAttribute(key, val);
    }
    svg.append(child);
  }
  return svg;
}

/** Runs a damped horizontal invalid micro-bump via WAAPI when motion is allowed. */
export function triggerBumpAnimation(el: HTMLElement | null, host: HTMLElement): void {
  if (!el || isElementReducedMotion(host) || typeof el.animate !== 'function') {
    return;
  }
  activeBumps.get(el)?.cancel();
  const duration = Math.round(getElementTransitionMs(host) * 2.2);
  if (duration <= 0) {
    return;
  }
  const anim = el.animate(
    [
      { transform: 'translateX(0)' },
      { transform: 'translateX(-3px)', offset: 0.25 },
      { transform: 'translateX(2.5px)', offset: 0.55 },
      { transform: 'translateX(-1px)', offset: 0.8 },
      { transform: 'translateX(0)' },
    ],
    {
      duration,
      easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
    },
  );
  activeBumps.set(el, anim);
  anim.addEventListener('finish', () => {
    if (activeBumps.get(el) === anim) {
      activeBumps.delete(el);
    }
  });
}

type ShadowRootWithRefTarget = ShadowRoot & { referenceTarget: string | null };

function resolveIdRefs(host: HTMLElement, attr: string): Element[] {
  const raw = host.getAttribute(attr)?.trim();
  if (!raw) {
    return [];
  }
  const rootNode = host.getRootNode();
  if (!(rootNode instanceof Document || rootNode instanceof ShadowRoot)) {
    return [];
  }
  const els: Element[] = [];
  for (const id of raw.split(/\s+/)) {
    const target = rootNode.getElementById(id);
    if (target) {
      els.push(target);
    }
  }
  return els;
}

function joinElementText(elements: readonly Element[]): string {
  return elements
    .map((el) => el.textContent?.trim() ?? '')
    .filter(Boolean)
    .join(' ');
}

/**
 * Bridges host `aria-label`, `aria-labelledby`, `aria-describedby`, and
 * `ShadowRoot.referenceTarget` to an internal control across Shadow DOM.
 * Returns `true` when an explicit host label (`aria-label` or `aria-labelledby`)
 * was applied so callers know whether to fall back to `<label>` association.
 */
export function syncAriaReferences(
  host: HTMLElement,
  root: ShadowRoot,
  control: HTMLElement,
  options?: { includeLabels?: boolean },
): boolean {
  if ('referenceTarget' in root) {
    (root as ShadowRootWithRefTarget).referenceTarget = control.id || 'control';
  }

  // Bridge aria-describedby via Element Reflection with aria-description text fallback.
  const describedBy = resolveIdRefs(host, 'aria-describedby');
  if ('ariaDescribedByElements' in control) {
    control.ariaDescribedByElements = describedBy.length > 0 ? describedBy : null;
  }
  const descriptionText = joinElementText(describedBy);
  if (descriptionText) {
    control.setAttribute('aria-description', descriptionText);
  } else {
    control.removeAttribute('aria-description');
  }

  const hostAriaLabel = host.getAttribute('aria-label');
  if (hostAriaLabel !== null) {
    control.setAttribute('aria-label', hostAriaLabel);
    if ('ariaLabelledByElements' in control) {
      control.ariaLabelledByElements = null;
    }
    return true;
  }

  const labelledBy = resolveIdRefs(host, 'aria-labelledby');
  if (labelledBy.length > 0) {
    if ('ariaLabelledByElements' in control) {
      control.ariaLabelledByElements = labelledBy;
    }
    const labelText = joinElementText(labelledBy);
    if (labelText) {
      control.setAttribute('aria-label', labelText);
    } else {
      control.removeAttribute('aria-label');
    }
    return true;
  }

  if (options?.includeLabels === false) {
    control.removeAttribute('aria-label');
    if ('ariaLabelledByElements' in control) {
      control.ariaLabelledByElements = null;
    }
  }
  return false;
}

/**
 * Shared base class for all `<peg-*>` custom elements.
 * Provides guarded `ElementInternals`, Declarative Shadow DOM reuse, and the
 * synchronous-on-connect / microtask-on-mutation validation lifecycle.
 */
export abstract class PegElement extends HTMLElement {
  /** Form and ARIA internals when supported by the runtime, otherwise `null`. */
  protected readonly internals: ElementInternals | null =
    typeof this.attachInternals === 'function' ? this.attachInternals() : null;

  #validationQueued = false;

  /**
   * Reuses an existing Declarative Shadow DOM root when present, or attaches a new
   * open shadow root, then adopts `sheets` without duplicating entries.
   */
  protected attachShadowRoot(
    sheets: CSSStyleSheet | readonly CSSStyleSheet[],
    options: ShadowRootInit = { mode: 'open', delegatesFocus: true },
  ): ShadowRoot {
    const isDeclarative = this.shadowRoot !== null;
    const root = this.shadowRoot ?? this.attachShadow(options);
    const toAdopt = (Array.isArray(sheets) ? sheets : [sheets]).filter(
      (sheet) => !root.adoptedStyleSheets.includes(sheet),
    );
    if (toAdopt.length > 0) {
      if (isDeclarative) {
        // Flush styles with transitions suppressed so DSD upgrades do not animate from UA defaults.
        const noTransition = getNoTransitionSheet();
        root.adoptedStyleSheets = [...root.adoptedStyleSheets, ...toAdopt, noTransition];
        void this.offsetWidth;
        root.adoptedStyleSheets = root.adoptedStyleSheets.filter((s) => s !== noTransition);
      } else {
        root.adoptedStyleSheets = [...root.adoptedStyleSheets, ...toAdopt];
      }
    }
    return root;
  }

  /** Validates initial attributes synchronously when connected to the document. */
  connectedCallback(): void {
    this.assertValidAttributes();
  }

  /** Defers attribute validation to a microtask so sequential JS updates settle first. */
  attributeChangedCallback(
    _name: string,
    oldValue: string | null,
    newValue: string | null,
  ): void {
    if (oldValue === newValue || !this.isConnected || this.#validationQueued) {
      return;
    }
    this.#validationQueued = true;
    queueMicrotask(() => {
      this.#validationQueued = false;
      if (this.isConnected) {
        this.assertValidAttributes();
      }
    });
  }

  /**
   * Returns an error message if current attributes are invalid, or `null` when valid.
   * Subclasses override this using pure validation helpers.
   */
  protected validateAttributes(): string | null {
    return null;
  }

  /** Throws an `Error` if `validateAttributes()` reports a violation. */
  protected assertValidAttributes(): void {
    const error = this.validateAttributes();
    if (error !== null) {
      throw new Error(error);
    }
  }

  /** Returns `true` when reduced motion is active via OS preference or `--peg-transition-duration`. */
  protected isReducedMotion(): boolean {
    return isElementReducedMotion(this);
  }

  /** Returns `--peg-transition-duration` in milliseconds, or `0` when reduced motion is active. */
  protected getTransitionDurationMs(fallback = 120): number {
    return getElementTransitionMs(this, fallback);
  }

  /** Reflects a boolean JS property onto a presence/absence HTML attribute. */
  protected reflectBooleanAttr(name: string, value: boolean): void {
    this.toggleAttribute(name, Boolean(value));
  }

  /** Reflects a string JS property onto an HTML attribute, removing it when `null`. */
  protected reflectStringAttr(name: string, value: string | null): void {
    if (value === null) {
      this.removeAttribute(name);
    } else {
      this.setAttribute(name, value);
    }
  }
}
