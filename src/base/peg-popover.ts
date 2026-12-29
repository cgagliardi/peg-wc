import { createStyleSheet } from './peg-element.ts';
import popoverCss from './peg-popover.css';

/** Shared constructable stylesheet for top-layer anchored `<peg-*>` popovers. */
export const popoverStyles = createStyleSheet(popoverCss);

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

/** Returns `true` when reduced motion is active via media query or `--peg-transition-duration: 0s`. */
export function isHostReducedMotion(host: HTMLElement): boolean {
  if (typeof window === 'undefined') {
    return true;
  }
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    return true;
  }
  const duration = getComputedStyle(host).getPropertyValue('--peg-transition-duration').trim();
  return duration === '0s' || duration === '0ms' || duration === '0';
}

/** Parses `--peg-transition-duration` in milliseconds for JS hide timers. */
export function getHostTransitionMs(host: HTMLElement): number {
  if (typeof window === 'undefined' || isHostReducedMotion(host)) {
    return 0;
  }
  const raw = getComputedStyle(host).getPropertyValue('--peg-transition-duration').trim();
  if (raw.endsWith('ms')) {
    return Number.parseFloat(raw) || 0;
  }
  if (raw.endsWith('s')) {
    return (Number.parseFloat(raw) || 0) * 1000;
  }
  return 120;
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
