/**
 * Main entrypoint for `peg-wc`.
 * Importing this module registers and re-exports all v1 components.
 */
import './components/button/peg-button.ts';
import './components/input/peg-input.ts';
import './components/select/peg-select.ts';
import './components/date-picker/peg-date-picker.ts';
import './components/checkbox/peg-checkbox.ts';
import './components/toggle/peg-toggle.ts';
import './components/radio/peg-radio.ts';
import './components/slider/peg-slider.ts';

export const PEG_WC_VERSION = '0.1.0';
export { PegButton, PegToggleButton } from './components/button/peg-button.ts';
export { PegInput, PegTextarea } from './components/input/peg-input.ts';
export { PegSelect } from './components/select/peg-select.ts';
export { PegDatePicker } from './components/date-picker/peg-date-picker.ts';
export { PegCheckbox } from './components/checkbox/peg-checkbox.ts';
export { PegToggle } from './components/toggle/peg-toggle.ts';
export { PegRadio } from './components/radio/peg-radio.ts';
export { PegSlider } from './components/slider/peg-slider.ts';
export { PegElement } from './base/peg-element.ts';
export { PegFormElement } from './base/peg-form-element.ts';
export { PegTextFieldElement } from './base/peg-text-field.ts';
export { PegCheckableElement } from './base/peg-checkable-element.ts';
export type {
  ButtonType,
  ButtonVariant,
  InputType,
  TextareaWrap,
  ToggleButtonVariant,
} from './base/validators.ts';
