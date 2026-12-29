import { createEl, createStyleSheet, defineElement } from '../../base/peg-element.ts';
import { textFieldStyles } from '../../base/peg-text-field.ts';
import {
  type TextareaWrap,
  validateTextareaAttributes,
} from './input-validators.ts';
import { PegTextEntryElement } from './peg-text-entry.ts';
import textareaCss from './peg-textarea.css';

const styles = createStyleSheet(textareaCss);

const OPTIONAL_ATTRS = [
  'placeholder',
  'rows',
  'cols',
  'minlength',
  'maxlength',
  'wrap',
  'autocomplete',
  'enterkeyhint',
] as const;

/**
 * Form-associated multi-line text input wrapping a native `<textarea>`.
 * Uses the `value` attribute when present, or initial light-DOM text content as the default value.
 */
export class PegTextarea extends PegTextEntryElement<HTMLTextAreaElement> {
  static observedAttributes = [
    'name',
    'value',
    'placeholder',
    'disabled',
    'readonly',
    'required',
    'rows',
    'cols',
    'minlength',
    'maxlength',
    'wrap',
    'autocomplete',
    'enterkeyhint',
    'aria-label',
    'aria-labelledby',
    'aria-describedby',
  ] as const;

  protected readonly optionalAttrs = OPTIONAL_ATTRS;
  #initialTextContent: string | null = null;

  constructor() {
    super([textFieldStyles, styles]);
  }

  /** Initial value from `value` attribute or initial light-DOM text, restored on form reset. */
  override get defaultValue(): string {
    return this.getAttribute('value') ?? this.#initialTextContent ?? '';
  }

  override set defaultValue(value: string) {
    this.setAttribute('value', value);
  }

  get rows(): number {
    const raw = this.getAttribute('rows');
    return raw === null ? 2 : Number(raw);
  }

  set rows(value: number) {
    this.setAttribute('rows', String(value));
  }

  get cols(): number {
    const raw = this.getAttribute('cols');
    return raw === null ? 20 : Number(raw);
  }

  set cols(value: number) {
    this.setAttribute('cols', String(value));
  }

  get wrap(): TextareaWrap {
    return this.getAttribute('wrap') === 'hard' ? 'hard' : 'soft';
  }

  set wrap(value: TextareaWrap) {
    this.setAttribute('wrap', value);
  }

  override connectedCallback(): void {
    if (this.#initialTextContent === null) {
      this.#initialTextContent = this.textContent ?? '';
    }
    super.connectedCallback();
  }

  protected override validateAttributes(): string | null {
    return validateTextareaAttributes({
      wrap: this.getAttribute('wrap'),
      minlength: this.getAttribute('minlength'),
      maxlength: this.getAttribute('maxlength'),
      rows: this.getAttribute('rows'),
      cols: this.getAttribute('cols'),
    });
  }

  protected override createOrAdoptControl(): HTMLTextAreaElement {
    return (
      this.root.querySelector<HTMLTextAreaElement>('[part="control"]') ??
      createEl('textarea', { id: 'control', class: 'control', part: 'control' })
    );
  }
}

defineElement('peg-textarea', PegTextarea);

declare global {
  interface HTMLElementTagNameMap {
    'peg-textarea': PegTextarea;
  }
}
