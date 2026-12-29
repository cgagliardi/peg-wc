import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  addDays,
  addMonths,
  applyMaskBackspace,
  applySeparatorKey,
  dayOfWeek,
  daysInMonth,
  formatDateForMask,
  formatMaskedInput,
  getDateMaskMeta,
  getLocalizedTodayLabel,
  parseFlexibleDate,
  parseIsoDate,
  parseStrictMaskDate,
  resolveLocale,
  toIsoDate,
} from '../../src/components/date-picker/date-utils.ts';

describe('date-utils calendar math', () => {
  it('computes daysInMonth including leap years', () => {
    assert.equal(daysInMonth(2024, 2), 29);
    assert.equal(daysInMonth(2026, 2), 28);
    assert.equal(daysInMonth(2000, 2), 29);
    assert.equal(daysInMonth(1900, 2), 28);
    assert.equal(daysInMonth(2026, 12), 31);
    assert.equal(daysInMonth(2026, 4), 30);
  });

  it('computes UTC dayOfWeek and addDays across DST/month boundaries', () => {
    assert.equal(dayOfWeek(2026, 12, 29), 2); // Tuesday
    assert.deepEqual(addDays({ year: 2026, month: 12, day: 31 }, 1), {
      year: 2027,
      month: 1,
      day: 1,
    });
    assert.deepEqual(addDays({ year: 2024, month: 3, day: 1 }, -1), {
      year: 2024,
      month: 2,
      day: 29,
    });
  });

  it('clamps month-end dates when adding months', () => {
    assert.deepEqual(addMonths({ year: 2024, month: 1, day: 31 }, 1), {
      year: 2024,
      month: 2,
      day: 29,
    });
    assert.deepEqual(addMonths({ year: 2026, month: 1, day: 31 }, 1), {
      year: 2026,
      month: 2,
      day: 28,
    });
  });

  it('round-trips valid ISO dates and rejects invalid ones', () => {
    assert.equal(toIsoDate({ year: 2026, month: 5, day: 7 }), '2026-05-07');
    assert.equal(toIsoDate(null), '');
    assert.deepEqual(parseIsoDate('2026-12-29'), { year: 2026, month: 12, day: 29 });
    assert.equal(parseIsoDate('2026-02-29'), null);
    assert.equal(parseIsoDate('2026-13-01'), null);
    assert.equal(parseIsoDate('12/29/2026'), null);
    assert.equal(parseIsoDate(''), null);
  });
});

describe('resolveLocale', () => {
  it('falls back to navigator.language when html lang is empty', () => {
    assert.equal(resolveLocale('', 'en-GB'), 'en-GB');
  });

  it('preserves browser region when html lang omits region and shares base language', () => {
    assert.equal(resolveLocale('en', 'en-GB'), 'en-GB');
    assert.equal(resolveLocale('EN', 'en-AU'), 'en-AU');
  });

  it('respects explicit html lang when language differs or region is specified', () => {
    assert.equal(resolveLocale('fr', 'en-GB'), 'fr');
    assert.equal(resolveLocale('en-GB', 'en-US'), 'en-GB');
    assert.equal(resolveLocale('de-DE', 'en-US'), 'de-DE');
  });

  it('falls back safely on invalid BCP 47 tags', () => {
    assert.equal(resolveLocale('not_a_valid_tag!!!', 'en-US'), 'en-US');
  });
});

describe('mask metadata, formatting, and flexible parsing', () => {
  it('derives locale templates and separators', () => {
    assert.equal(getDateMaskMeta('en-US').template, 'MM/DD/YYYY');
    assert.equal(getDateMaskMeta('en-GB').template, 'DD/MM/YYYY');
    assert.equal(getDateMaskMeta('de-DE').template, 'DD.MM.YYYY');
    assert.equal(getDateMaskMeta('fr-FR').template, 'DD/MM/YYYY');
    assert.equal(getDateMaskMeta('ja-JP').template, 'YYYY/MM/DD');
  });

  it('formats raw digits into localized masks', () => {
    const us = getDateMaskMeta('en-US');
    const jp = getDateMaskMeta('ja-JP');
    assert.equal(formatMaskedInput('12', us, { allowTrailingSep: true }), '12/');
    assert.equal(formatMaskedInput('12', us, { allowTrailingSep: false }), '12');
    assert.equal(formatMaskedInput('12132026', us, { allowTrailingSep: true }), '12/13/2026');
    assert.equal(formatMaskedInput('20261213', jp, { allowTrailingSep: true }), '2026/12/13');
    assert.equal(formatDateForMask({ year: 2026, month: 12, day: 13 }, us), '12/13/2026');
    assert.equal(formatDateForMask({ year: 2026, month: 12, day: 13 }, getDateMaskMeta('de-DE')), '13.12.2026');
  });

  it('parses strict mask text and rejects incomplete values', () => {
    const us = getDateMaskMeta('en-US');
    assert.deepEqual(parseStrictMaskDate('12/13/2026', us), { year: 2026, month: 12, day: 13 });
    assert.equal(parseStrictMaskDate('12/13/26', us), null);
    assert.equal(parseStrictMaskDate('02/29/2026', us), null);
  });

  it('parses flexible pasted formats cleanly', () => {
    const usOrder = getDateMaskMeta('en-US').partOrder;
    const jpOrder = getDateMaskMeta('ja-JP').partOrder;

    assert.deepEqual(parseFlexibleDate('12/13/2026', usOrder), { year: 2026, month: 12, day: 13 });
    assert.deepEqual(parseFlexibleDate('3/5/2026', usOrder), { year: 2026, month: 3, day: 5 });
    assert.deepEqual(parseFlexibleDate('2026-12-13', usOrder), { year: 2026, month: 12, day: 13 });
    assert.deepEqual(parseFlexibleDate('13.12.2026', usOrder), { year: 2026, month: 12, day: 13 });
    assert.deepEqual(parseFlexibleDate('12132026', usOrder), { year: 2026, month: 12, day: 13 });
    assert.deepEqual(parseFlexibleDate('20261213', usOrder), { year: 2026, month: 12, day: 13 });
    assert.deepEqual(parseFlexibleDate('20261213', jpOrder), { year: 2026, month: 12, day: 13 });
    assert.equal(parseFlexibleDate('99/99/2026', usOrder), null);
    assert.equal(parseFlexibleDate('not-a-date', usOrder), null);
  });
});

describe('localization and mask key-editing helpers', () => {
  it('returns localized Today labels via Intl.RelativeTimeFormat with fallback', () => {
    assert.equal(getLocalizedTodayLabel('en-US'), 'Today');
    assert.equal(getLocalizedTodayLabel('de-DE'), 'Heute');
    assert.equal(getLocalizedTodayLabel('ja-JP'), '今日');
    assert.equal(getLocalizedTodayLabel('not_a_valid_tag!!!'), 'Today');
  });

  it('handles separator insertion, duplicate absorption, zero-padding, and backspace', () => {
    const us = getDateMaskMeta('en-US');
    assert.deepEqual(applySeparatorKey('3', 1, us), { value: '03/', caret: 3, changed: true });
    assert.deepEqual(applySeparatorKey('03/', 3, us), { value: '03/', caret: 3, changed: false });
    assert.deepEqual(applySeparatorKey('03/05/2026', 2, us), {
      value: '03/05/2026',
      caret: 3,
      changed: false,
    });
    assert.deepEqual(applyMaskBackspace('12/', 3, us), { value: '1', caret: 1, changed: true });
    assert.equal(applyMaskBackspace('12', 2, us), null);
  });
});
