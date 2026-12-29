/** Raw attribute snapshot used to validate `<peg-select>`. */
export interface SelectAttributeSnapshot {
  readonly multiple: boolean;
}

/** Validates attribute combinations on `<peg-select>`. */
export function validateSelectAttributes(attrs: SelectAttributeSnapshot): string | null {
  if (attrs.multiple) {
    return '<peg-select>: "multiple" is not supported in v1.';
  }
  return null;
}
