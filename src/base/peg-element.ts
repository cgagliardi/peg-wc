/**
 * Creates a constructable `CSSStyleSheet` shared across all instances of a component class.
 */
export function createStyleSheet(cssText: string): CSSStyleSheet {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(cssText);
  return sheet;
}

let noTransitionSheet: CSSStyleSheet | null = null;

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
   * Subclasses override this using pure helpers from `src/base/validators.ts`.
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

  /** Reflects a boolean JS property onto a presence/absence HTML attribute. */
  protected reflectBooleanAttr(name: string, value: boolean): void {
    if (value) {
      this.setAttribute(name, '');
    } else {
      this.removeAttribute(name);
    }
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
