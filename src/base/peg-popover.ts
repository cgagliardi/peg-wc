import {
  createStyleSheet,
  getElementTransitionMs,
  isElementReducedMotion,
} from './peg-element.ts';
import popoverCss from './peg-popover.css';

/** Shared constructable stylesheet for top-layer anchored `<peg-*>` popovers. */
export const popoverStyles = createStyleSheet(popoverCss);

export {
  getElementTransitionMs as getHostTransitionMs,
  isElementReducedMotion as isHostReducedMotion,
};

/** Whether the runtime supports the native Popover API. */
export const supportsPopover =
  typeof HTMLElement !== 'undefined' && typeof HTMLElement.prototype.showPopover === 'function';

/** Options controlling anchored popover sizing and viewport collision flipping. */
export interface PositionPopoverOptions {
  /** Gap in pixels between the anchor and popover. Defaults to `6`. */
  gap?: number;
  /** Minimum viewport space below before flipping above. Defaults to `180`. */
  minSpaceBelow?: number;
  /** Optional ceiling for `max-height` in pixels (useful for scrollable listboxes). */
  maxHeight?: number;
  /** When `true`, forces popover width to match the anchor width instead of `min-width`. */
  fixedWidth?: boolean;
  /** When `false`, leaves popover sizing to CSS instead of tying it to the anchor width. Defaults to `true`. */
  matchAnchorWidth?: boolean;
}

let activePopoverCloser: (() => void) | null = null;

/** Registers the active popover closer, closing any previously open peg popover. */
export function registerActivePopover(closer: () => void): void {
  if (activePopoverCloser && activePopoverCloser !== closer) {
    activePopoverCloser();
  }
  activePopoverCloser = closer;
}

/** Clears the active popover registration if it matches `closer`. */
export function clearActivePopover(closer: () => void): void {
  if (activePopoverCloser === closer) {
    activePopoverCloser = null;
  }
}

/** Promotes a popover element to the top layer, falling back to a fixed class. */
export function showTopLayerPopover(el: HTMLElement): void {
  if (supportsPopover) {
    try {
      if (!el.matches(':popover-open')) {
        el.showPopover();
      }
    } catch {
      el.classList.add('is-fallback-open');
    }
  } else {
    el.classList.add('is-fallback-open');
  }
}

/** Removes a popover element from the top layer and clears closing/fallback classes. */
export function hideTopLayerPopover(el: HTMLElement): void {
  el.classList.remove('is-closing');
  if (supportsPopover) {
    try {
      if (el.matches(':popover-open')) {
        el.hidePopover();
      }
    } catch {
      // Ignore if already removed from top layer.
    }
  }
  el.classList.remove('is-fallback-open');
}

/**
 * Positions `popover` relative to `anchor` with automatic top/bottom flipping
 * and RTL-aware inline alignment.
 */
export function positionAnchoredPopover(
  anchor: HTMLElement,
  popover: HTMLElement,
  host: HTMLElement,
  options: PositionPopoverOptions = {},
): 'top' | 'bottom' {
  const gap = options.gap ?? 6;
  const minSpaceBelow = options.minSpaceBelow ?? 180;
  const rect = anchor.getBoundingClientRect();
  const viewportW = window.innerWidth;
  const viewportH = window.innerHeight;
  const viewportPad = 12;
  const spaceBelow = viewportH - rect.bottom - viewportPad;
  const spaceAbove = rect.top - viewportPad;

  const placeTop = spaceBelow < minSpaceBelow && spaceAbove > spaceBelow;
  const placement: 'top' | 'bottom' = placeTop ? 'top' : 'bottom';
  popover.dataset.placement = placement;

  const matchAnchorWidth = options.matchAnchorWidth ?? true;
  if (!matchAnchorWidth) {
    popover.style.maxWidth = `${Math.round(viewportW - 16)}px`;
  } else if (options.fixedWidth) {
    popover.style.width = `${Math.round(rect.width)}px`;
  } else {
    popover.style.minWidth = `${Math.round(rect.width)}px`;
    popover.style.maxWidth = `${Math.round(Math.max(rect.width, viewportW - 16))}px`;
  }

  if (options.maxHeight !== undefined) {
    const desiredMax = Math.min(options.maxHeight, Math.max(140, Math.max(spaceBelow, spaceAbove)));
    const available = Math.max(110, (placeTop ? spaceAbove : spaceBelow) - gap);
    popover.style.maxHeight = `${Math.round(Math.min(desiredMax, available))}px`;
  }

  const popWidth = !matchAnchorWidth
    ? popover.offsetWidth || 280
    : options.fixedWidth
      ? rect.width
      : Math.max(rect.width, popover.offsetWidth);
  const isRtl = getComputedStyle(host).direction === 'rtl';
  if (isRtl) {
    popover.style.left = 'auto';
    popover.style.right = `${Math.round(Math.max(8, Math.min(viewportW - popWidth - 8, viewportW - rect.right)))}px`;
  } else {
    popover.style.right = 'auto';
    popover.style.left = `${Math.round(Math.max(8, Math.min(viewportW - popWidth - 8, rect.left)))}px`;
  }

  if (placeTop) {
    popover.style.top = 'auto';
    popover.style.bottom = `${(viewportH - rect.top + gap).toFixed(2)}px`;
  } else {
    popover.style.bottom = 'auto';
    popover.style.top = `${(rect.bottom + gap).toFixed(2)}px`;
  }

  return placement;
}

/** Callbacks driving `PopoverController` lifecycle events. */
export interface PopoverControllerCallbacks {
  readonly onOutsidePointerDown: () => void;
  readonly onResize: () => void;
  readonly onScrollOutside: () => void;
  readonly onCloseFromRegistry: () => void;
}

/**
 * Shared top-layer popover lifecycle manager handling exclusive registration,
 * closing transition timers, and global outside-pointer/resize/scroll dismissal.
 */
export class PopoverController {
  readonly #host: HTMLElement;
  readonly #callbacks: PopoverControllerCallbacks;
  #isOpen = false;
  #popover: HTMLElement | null = null;
  #closeTimer: number | null = null;
  #scrollAttachFrame: number | null = null;
  #listenersAttached = false;

  readonly #closeFromRegistry = (): void => {
    this.#callbacks.onCloseFromRegistry();
  };

  constructor(host: HTMLElement, callbacks: PopoverControllerCallbacks) {
    this.#host = host;
    this.#callbacks = callbacks;
  }

  /** Whether the controlled popover is currently open. */
  get isOpen(): boolean {
    return this.#isOpen;
  }

  /** Registers as active popover, cancels pending close timers, and promotes `popover`. */
  open(popover: HTMLElement): void {
    this.#popover = popover;
    registerActivePopover(this.#closeFromRegistry);
    this.clearCloseTimer();
    popover.classList.remove('is-closing');
    showTopLayerPopover(popover);
    this.#isOpen = true;
    this.#attachGlobalListeners();
  }

  /** Marks the popover closed, detaches global listeners, and animates or hides immediately. */
  close(popover: HTMLElement): void {
    this.#isOpen = false;
    this.#popover = popover;
    clearActivePopover(this.#closeFromRegistry);
    this.#detachGlobalListeners();
    popover.classList.remove('is-open');

    if (isElementReducedMotion(this.#host)) {
      hideTopLayerPopover(popover);
    } else {
      popover.classList.add('is-closing');
      const wait = Math.max(120, getElementTransitionMs(this.#host) * 1.4);
      this.#closeTimer = window.setTimeout(() => {
        this.#closeTimer = null;
        hideTopLayerPopover(popover);
      }, wait);
    }
  }

  /** Cancels any pending exit hide timeout. */
  clearCloseTimer(): void {
    if (this.#closeTimer !== null) {
      window.clearTimeout(this.#closeTimer);
      this.#closeTimer = null;
    }
  }

  /** Immediately tears down listeners, timers, and open top-layer state on disconnect. */
  destroy(popover: HTMLElement | null): void {
    this.#detachGlobalListeners();
    this.clearCloseTimer();
    if (this.#isOpen) {
      this.#isOpen = false;
      if (popover) {
        hideTopLayerPopover(popover);
      }
    }
    clearActivePopover(this.#closeFromRegistry);
  }

  #attachGlobalListeners(): void {
    if (this.#listenersAttached) {
      return;
    }
    this.#listenersAttached = true;
    document.addEventListener('pointerdown', this.#handleOutsidePointerDown);
    window.addEventListener('resize', this.#handleWindowResize);
    // Defer scroll listener by one frame so focus-induced scroll on open does not dismiss immediately.
    this.#scrollAttachFrame = requestAnimationFrame(() => {
      this.#scrollAttachFrame = null;
      if (this.#isOpen && this.#listenersAttached) {
        window.addEventListener('scroll', this.#handleWindowScroll, true);
      }
    });
  }

  #detachGlobalListeners(): void {
    if (this.#scrollAttachFrame !== null) {
      cancelAnimationFrame(this.#scrollAttachFrame);
      this.#scrollAttachFrame = null;
    }
    if (!this.#listenersAttached) {
      return;
    }
    this.#listenersAttached = false;
    document.removeEventListener('pointerdown', this.#handleOutsidePointerDown);
    window.removeEventListener('resize', this.#handleWindowResize);
    window.removeEventListener('scroll', this.#handleWindowScroll, true);
  }

  #handleOutsidePointerDown = (event: PointerEvent): void => {
    if (this.#isOpen && !event.composedPath().includes(this.#host)) {
      this.#callbacks.onOutsidePointerDown();
    }
  };

  #handleWindowResize = (): void => {
    if (this.#isOpen) {
      this.#callbacks.onResize();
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
    this.#callbacks.onScrollOutside();
  };
}
