/** Location-agnostic calendar date without a time zone offset. */
export interface PlainDate {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

/** Ordered date segment key derived from `Intl.DateTimeFormat`. */
export type DatePartKey = 'month' | 'day' | 'year';

/** Locale-derived input mask structure (`MM/DD/YYYY`, `DD.MM.YYYY`, `YYYY/MM/DD`, etc.). */
export interface DateMaskMeta {
  readonly partOrder: readonly [DatePartKey, DatePartKey, DatePartKey];
  readonly lengths: readonly [number, number, number];
  readonly sep: string;
  readonly template: string;
}

const SUNDAY_REGIONS = new Set([
  'US',
  'CA',
  'JP',
  'BR',
  'MX',
  'KR',
  'TW',
  'HK',
  'IL',
  'PH',
  'SG',
  'TH',
  'ZA',
  'SA',
  'IN',
  'AU',
  'NZ',
]);

const SATURDAY_REGIONS = new Set([
  'EG',
  'DZ',
  'IR',
  'IQ',
  'JO',
  'KW',
  'LY',
  'OM',
  'QA',
  'SD',
  'SY',
  'YE',
]);

const DEFAULT_MASK_META: DateMaskMeta = {
  partOrder: ['month', 'day', 'year'],
  lengths: [2, 2, 4],
  sep: '/',
  template: 'MM/DD/YYYY',
};

function stripBidi(text: string): string {
  return text.replace(/[\u200e\u200f\u061c]/g, '');
}

function pad(n: number, width = 2): string {
  return String(n).padStart(width, '0');
}

/** Returns the number of days in the given 1-indexed Gregorian month. */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Returns the day of week (`0` = Sunday .. `6` = Saturday) for a calendar date. */
export function dayOfWeek(year: number, month: number, day: number): number {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

/** Returns a new `PlainDate` shifted by `delta` days using UTC calendar math. */
export function addDays(date: PlainDate, delta: number): PlainDate {
  const dt = new Date(Date.UTC(date.year, date.month - 1, date.day + delta));
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
  };
}

/** Returns a new `PlainDate` shifted by `delta` months, clamping month-end days. */
export function addMonths(date: PlainDate, delta: number): PlainDate {
  const total = date.year * 12 + (date.month - 1) + delta;
  const year = Math.floor(total / 12);
  const month = (((total % 12) + 12) % 12) + 1;
  return { year, month, day: Math.min(date.day, daysInMonth(year, month)) };
}

/** Compares two `PlainDate` values (`< 0`, `0`, or `> 0`). */
export function comparePlainDates(a: PlainDate, b: PlainDate): number {
  if (a.year !== b.year) {
    return a.year - b.year;
  }
  if (a.month !== b.month) {
    return a.month - b.month;
  }
  return a.day - b.day;
}

/** Returns `true` when both values represent the same calendar date. */
export function isSameDate(a: PlainDate | null, b: PlainDate | null): boolean {
  return a !== null && b !== null && a.year === b.year && a.month === b.month && a.day === b.day;
}

/** Returns a `PlainDate` if `(year, month, day)` is a valid Gregorian date, otherwise `null`. */
export function makeValidDate(year: number, month: number, day: number): PlainDate | null {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < 100 ||
    year > 9999 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > daysInMonth(year, month)
  ) {
    return null;
  }
  return { year, month, day };
}

/** Formats a `PlainDate` as ISO `YYYY-MM-DD`, or `''` when `null`. */
export function toIsoDate(date: PlainDate | null): string {
  if (!date) {
    return '';
  }
  return `${pad(date.year, 4)}-${pad(date.month, 2)}-${pad(date.day, 2)}`;
}

/** Parses a strict ISO `YYYY-MM-DD` string into a `PlainDate`, or `null` when invalid. */
export function parseIsoDate(iso: string | null | undefined): PlainDate | null {
  if (!iso) {
    return null;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) {
    return null;
  }
  return makeValidDate(Number(match[1]), Number(match[2]), Number(match[3]));
}

/** Returns today's local calendar date without a time zone offset. */
export function todayPlainDate(): PlainDate {
  const now = new Date();
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  };
}

/**
 * Resolves the effective BCP 47 locale from `<html lang>` and `navigator.language`.
 * Preserves the browser's region subtag when `<html lang>` omits a region and shares
 * the same base language (e.g. `lang="en"` + `en-GB` → `en-GB`).
 */
export function resolveLocale(docLang: string, navLang: string): string {
  const cleanDoc = docLang.trim();
  const cleanNav = navLang.trim() || 'en-US';
  const candidate = !cleanDoc
    ? cleanNav
    : !cleanDoc.includes('-') &&
        cleanNav.includes('-') &&
        cleanDoc.toLowerCase() === cleanNav.split('-')[0]!.toLowerCase()
      ? cleanNav
      : cleanDoc;

  try {
    new Intl.DateTimeFormat(candidate);
    return candidate;
  } catch {
    return 'en-US';
  }
}

export function validateDatePickerAttributes(attrs: DatePickerAttributeSnapshot): string | null {
  const minRaw = attrs.min?.trim() ?? '';
  const maxRaw = attrs.max?.trim() ?? '';

  if (minRaw !== '' && !parseIsoDate(minRaw)) {
    return `<peg-date-picker>: invalid "min" date "${attrs.min}". Expected YYYY-MM-DD.`;
  }
  if (maxRaw !== '' && !parseIsoDate(maxRaw)) {
    return `<peg-date-picker>: invalid "max" date "${attrs.max}". Expected YYYY-MM-DD.`;
  }
  if (minRaw !== '' && maxRaw !== '' && minRaw > maxRaw) {
    return `<peg-date-picker>: "min" (${minRaw}) cannot be greater than "max" (${maxRaw}).`;
  }
  return null;
}

/** Raw attribute snapshot used to validate `<peg-date-picker>`. */
export interface DatePickerAttributeSnapshot {
  readonly min: string | null;
  readonly max: string | null;
}

/** Result of handling a mask separator or Backspace key inside a date input. */
export interface MaskEditResult {
  readonly value: string;
  readonly caret: number;
  readonly changed: boolean;
}

/**
 * Handles typing a separator key (`/`, `-`, `.`) in a collapsed masked date input.
 * Absorbs duplicates, zero-pads single-digit day/month segments, and skips existing separators.
 */
export function applySeparatorKey(
  value: string,
  caret: number,
  meta: DateMaskMeta,
): MaskEditResult | null {
  const sep = meta.sep;
  if (caret > 0 && value[caret - 1] === sep) {
    return { value, caret, changed: false };
  }
  if (caret === value.length) {
    const parts = value.split(sep);
    const segIdx = parts.length - 1;
    if (segIdx >= 2) {
      return { value, caret, changed: false };
    }
    const curSeg = parts[segIdx] ?? '';
    if (!curSeg) {
      return { value, caret, changed: false };
    }
    if (meta.lengths[segIdx] === 2 && curSeg.length === 1) {
      parts[segIdx] = curSeg.padStart(2, '0');
    }
    const nextValue = `${parts.join(sep)}${sep}`;
    return { value: nextValue, caret: nextValue.length, changed: true };
  }
  if (value[caret] === sep) {
    return { value, caret: caret + 1, changed: false };
  }
  return null;
}

/**
 * Handles Backspace immediately after an auto-inserted separator by deleting
 * both the separator and the digit before it.
 */
export function applyMaskBackspace(
  value: string,
  caret: number,
  meta: DateMaskMeta,
): MaskEditResult | null {
  if (caret > 0 && value[caret - 1] === meta.sep) {
    const cutStart = Math.max(0, caret - 2);
    return {
      value: value.slice(0, cutStart) + value.slice(caret),
      caret: cutStart,
      changed: true,
    };
  }
  return null;
}

/** Returns the localized label for "today" via `Intl.RelativeTimeFormat`, falling back to `'Today'`. */
export function getLocalizedTodayLabel(locale: string): string {
  try {
    const raw = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(0, 'day');
    if (!raw) {
      return 'Today';
    }
    return raw.charAt(0).toLocaleUpperCase(locale) + raw.slice(1);
  } catch {
    return 'Today';
  }
}

/** Derives segment order, separator, and placeholder template for `locale`. */
export function getDateMaskMeta(locale: string): DateMaskMeta {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat(locale, {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone: 'UTC',
    }).formatToParts(new Date(Date.UTC(2026, 11, 29)));
  } catch {
    return DEFAULT_MASK_META;
  }

  const order: DatePartKey[] = [];
  let sep = '/';
  for (const part of parts) {
    if (part.type === 'month' || part.type === 'day' || part.type === 'year') {
      order.push(part.type);
    } else if (part.type === 'literal' && order.length === 1) {
      const cleaned = stripBidi(part.value).trim();
      if (cleaned) {
        sep = cleaned.slice(0, 1);
      }
    }
  }

  if (order.length !== 3) {
    return DEFAULT_MASK_META;
  }

  const partOrder = [order[0]!, order[1]!, order[2]!] as const;
  const lengths = [
    partOrder[0] === 'year' ? 4 : 2,
    partOrder[1] === 'year' ? 4 : 2,
    partOrder[2] === 'year' ? 4 : 2,
  ] as const;
  const template = partOrder
    .map((part) => (part === 'year' ? 'YYYY' : part === 'month' ? 'MM' : 'DD'))
    .join(sep);

  return { partOrder, lengths, sep, template };
}

/** Returns the localized first day of the week (`0` = Sunday .. `6` = Saturday). */
export function getFirstDayOfWeek(locale: string): number {
  try {
    const loc = new Intl.Locale(locale) as Intl.Locale & {
      getWeekInfo?: () => { firstDay?: number };
      weekInfo?: { firstDay?: number };
    };
    const info = typeof loc.getWeekInfo === 'function' ? loc.getWeekInfo() : loc.weekInfo;
    if (info && typeof info.firstDay === 'number') {
      return info.firstDay % 7;
    }
  } catch {
    // Fall through to region lookup.
  }

  const segments = locale.split('-');
  const region = segments.length > 1 ? segments[segments.length - 1]!.toUpperCase() : '';
  if (SATURDAY_REGIONS.has(region)) {
    return 6;
  }
  if (SUNDAY_REGIONS.has(region) || !region) {
    return 0;
  }
  return 1;
}

/** Returns 12 localized month names using `Intl.DateTimeFormat`. */
export function getMonthNames(locale: string, style: 'long' | 'short' = 'long'): string[] {
  const fmt = new Intl.DateTimeFormat(locale, { month: style, timeZone: 'UTC' });
  return Array.from({ length: 12 }, (_, idx) => fmt.format(new Date(Date.UTC(2026, idx, 1))));
}

/** Returns 7 localized weekday labels starting at `firstDay` (`0` = Sunday). */
export function getWeekdayNames(locale: string, firstDay: number): string[] {
  const fmt = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' });
  // 2023-01-01 was a Sunday (dayOfWeek = 0).
  return Array.from({ length: 7 }, (_, idx) => {
    const dow = (firstDay + idx) % 7;
    const label = fmt.format(new Date(Date.UTC(2023, 0, 1 + dow)));
    return label.length > 3 ? label.slice(0, 2) : label;
  });
}

/** Formats a `PlainDate` as a full localized label for screen readers. */
export function formatAriaDate(date: PlainDate, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(date.year, date.month - 1, date.day)));
}

/** Formats a `PlainDate` to match the active locale mask (`12/29/2026`, `29.12.2026`, etc.). */
export function formatDateForMask(date: PlainDate | null, meta: DateMaskMeta): string {
  if (!date) {
    return '';
  }
  return meta.partOrder
    .map((part) => (part === 'year' ? pad(date.year, 4) : pad(date[part], 2)))
    .join(meta.sep);
}

/**
 * Formats raw typed digits into the active locale mask, inserting separators
 * automatically as each segment completes.
 */
export function formatMaskedInput(
  raw: string,
  meta: DateMaskMeta,
  options: { allowTrailingSep: boolean },
): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (!digits) {
    return '';
  }
  let out = '';
  let pos = 0;

  for (let i = 0; i < 3; i += 1) {
    if (pos >= digits.length) {
      break;
    }
    const len = meta.lengths[i]!;
    const chunk = digits.slice(pos, pos + len);
    pos += chunk.length;
    out += chunk;
    if (i < 2 && chunk.length === len && (pos < digits.length || options.allowTrailingSep)) {
      out += meta.sep;
    }
  }
  return out;
}

function mapPartsToDate(
  values: readonly [number, number, number],
  order: readonly [DatePartKey, DatePartKey, DatePartKey],
): PlainDate | null {
  const map: Record<DatePartKey, number> = { year: 0, month: 0, day: 0 };
  for (let i = 0; i < 3; i += 1) {
    map[order[i]!] = values[i]!;
  }
  return makeValidDate(map.year, map.month, map.day);
}

/** Strictly parses text that matches the active mask structure (`MM/DD/YYYY`, etc.). */
export function parseStrictMaskDate(text: string, meta: DateMaskMeta): PlainDate | null {
  const parts = text.split(meta.sep);
  if (parts.length !== 3) {
    return null;
  }
  for (let i = 0; i < 3; i += 1) {
    const part = parts[i]!;
    if (!/^\d+$/.test(part) || part.length !== meta.lengths[i]!) {
      return null;
    }
  }
  return mapPartsToDate(
    [Number(parts[0]), Number(parts[1]), Number(parts[2])],
    meta.partOrder,
  );
}

/**
 * Parses pasted or user-entered dates across ISO (`2026-12-13`), separated locale
 * formats (`12/13/2026`, `3/5/2026`, `13.12.2026`), and raw 8-digit strings (`12132026`).
 */
export function parseFlexibleDate(
  rawText: string,
  partOrder: readonly [DatePartKey, DatePartKey, DatePartKey],
): PlainDate | null {
  const text = stripBidi(rawText).trim();
  if (!text) {
    return null;
  }

  const isoMatch = /^(\d{4})[/.\-\s]+(\d{1,2})[/.\-\s]+(\d{1,2})$/.exec(text);
  if (isoMatch) {
    return makeValidDate(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  }

  const sepMatch = /^(\d{1,4})([/.\-\s]+)(\d{1,2})[/.\-\s]+(\d{1,4})$/.exec(text);
  if (sepMatch) {
    const a = Number(sepMatch[1]);
    const sepUsed = sepMatch[2]!.trim();
    const b = Number(sepMatch[3]);
    const c = Number(sepMatch[4]);

    if (sepUsed === '.' && sepMatch[4]!.length === 4) {
      const dmy = makeValidDate(c, b, a);
      if (dmy) {
        return dmy;
      }
    }

    const primary = mapPartsToDate([a, b, c], partOrder);
    if (primary) {
      return primary;
    }

    // Fall back to swapping month/day only when unambiguous (e.g. pasting 13/12/2026 in en-US).
    if (partOrder[2] === 'year' && sepMatch[4]!.length === 4) {
      return mapPartsToDate([a, b, c], [partOrder[1], partOrder[0], 'year']);
    }
    return null;
  }

  if (/^\d{8}$/.test(text)) {
    const ymd = () =>
      makeValidDate(Number(text.slice(0, 4)), Number(text.slice(4, 6)), Number(text.slice(6, 8)));

    if (partOrder[0] === 'year') {
      return ymd();
    }
    const primary = mapPartsToDate(
      [Number(text.slice(0, 2)), Number(text.slice(2, 4)), Number(text.slice(4, 8))],
      partOrder,
    );
    if (primary) {
      return primary;
    }
    const swapped = mapPartsToDate(
      [Number(text.slice(0, 2)), Number(text.slice(2, 4)), Number(text.slice(4, 8))],
      [partOrder[1], partOrder[0], 'year'],
    );
    return swapped ?? ymd();
  }

  return null;
}
