/**
 * Main entrypoint for `peg-wc`.
 * Importing this module registers and re-exports all v1 components.
 */
import './components/button/peg-button.ts';

export const PEG_WC_VERSION = '0.1.0';
export { PegButton } from './components/button/peg-button.ts';
export { PegElement } from './base/peg-element.ts';
export type { ButtonType } from './base/validators.ts';
