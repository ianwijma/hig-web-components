// The value format, the range and the calendar maths of the date controls (S27), and the locale helpers they use.
import { expect, test } from 'bun:test';
import { getDateFieldName, getTodayName, gregorianLocale } from '../../packages/core/src/locale/calendar';
import {
  clampDate,
  currentDateValue,
  dateRange,
  datePartsOf,
  daysInMonth,
  formatDateValue,
  inDateRange,
  overlapsDateRange,
  parseDateValue,
  usableStep,
  type GlassDateKind,
} from '../../packages/core/src/locale/date-value';

const roundTrip = (kind: GlassDateKind, text: string) => {
  const minutes = parseDateValue(kind, text);
  return minutes === null ? null : formatDateValue(kind, minutes);
};

test('the text form of each kind reads and writes back', () => {
  expect(roundTrip('date', '2026-12-24')).toBe('2026-12-24');
  expect(roundTrip('date', '0001-01-01')).toBe('0001-01-01');
  expect(roundTrip('date', '0099-02-28')).toBe('0099-02-28');
  expect(roundTrip('date', '9999-12-31')).toBe('9999-12-31');
  expect(roundTrip('date', '1969-07-20')).toBe('1969-07-20');
  expect(roundTrip('time', '00:00')).toBe('00:00');
  expect(roundTrip('time', '23:59')).toBe('23:59');
  expect(roundTrip('date-time', '2026-12-24T17:30')).toBe('2026-12-24T17:30');
});

test('a space for the T and seconds are read, as native inputs do, and written back in the short form', () => {
  expect(roundTrip('date-time', '2026-12-24 17:30')).toBe('2026-12-24T17:30');
  expect(roundTrip('time', '17:30:59')).toBe('17:30');
  expect(roundTrip('date-time', '2026-12-24T17:30:59.123')).toBe('2026-12-24T17:30');
});

test('text that is not a real day or time of the kind is no value', () => {
  for (const text of ['', 'x', '2026-02-29', '2026-13-01', '2026-00-10', '2026-04-31', '0000-01-01', '2026-1-1', '2026-12-24T10:00', ' 2026-12-24']) {
    expect(parseDateValue('date', text)).toBeNull();
  }
  for (const text of ['24:00', '10:60', '9:00', '2026-12-24']) expect(parseDateValue('time', text)).toBeNull();
  for (const text of ['2026-12-24', '2026-12-24T24:00']) expect(parseDateValue('date-time', text)).toBeNull();
  expect(parseDateValue('date', null)).toBeNull();
});

test('months have their length, leap years too', () => {
  expect([daysInMonth(2024, 2), daysInMonth(2023, 2), daysInMonth(1900, 2), daysInMonth(2000, 2), daysInMonth(2024, 12)]).toEqual([29, 28, 28, 29, 31]);
});

test('the clock of the user is read in local time', () => {
  const now = new Date(2026, 11, 24, 23, 45, 59);
  expect(formatDateValue('date', currentDateValue('date', now))).toBe('2026-12-24');
  expect(formatDateValue('time', currentDateValue('time', now))).toBe('23:45');
  expect(formatDateValue('date-time', currentDateValue('date-time', now))).toBe('2026-12-24T23:45');
});

const clamped = (kind: GlassDateKind, value: string, min: string, max: string, interval = 1) => {
  const step = usableStep(kind, min, max, interval);
  return formatDateValue(kind, clampDate(kind, parseDateValue(kind, value)!, dateRange(kind, min, max, step), step));
};

test('min and max hold a value between them', () => {
  expect(clamped('date', '2026-12-24', '2026-01-01', '2026-06-30')).toBe('2026-06-30');
  expect(clamped('date', '2025-12-24', '2026-01-01', '2026-06-30')).toBe('2026-01-01');
  expect(clamped('date', '2026-03-03', '2026-01-01', '2026-06-30')).toBe('2026-03-03');
  expect(clamped('date-time', '2026-01-01T08:00', '2026-01-01T09:30', '')).toBe('2026-01-01T09:30');
});

test('a bound that is missing or not a date is no bound', () => {
  expect(clamped('date', '2026-12-24', '', '')).toBe('2026-12-24');
  expect(clamped('date', '2026-12-24', 'soon', '2026-99-99')).toBe('2026-12-24');
  expect(datePartsOf(dateRange('date', null, null).min).year).toBe(1);
  expect(datePartsOf(dateRange('date', null, null).max)).toMatchObject({ year: 9999, month: 12, day: 31 });
});

test('a max before the min is the min, like a native range', () => {
  expect(clamped('date', '2026-12-24', '2026-06-01', '2026-01-01')).toBe('2026-06-01');
});

test('a time range can go past midnight', () => {
  const range = dateRange('time', '22:00', '02:00');
  const at = (text: string) => inDateRange(parseDateValue('time', text)!, range);
  expect([at('23:00'), at('01:59'), at('02:00'), at('02:01'), at('12:00'), at('21:59')]).toEqual([true, true, true, false, false, false]);
  expect(clamped('time', '04:00', '22:00', '02:00')).toBe('02:00');
  expect(clamped('time', '20:00', '22:00', '02:00')).toBe('22:00');
  expect(overlapsDateRange(12 * 60, 12 * 60 + 59, range)).toBe(false);
  expect(overlapsDateRange(2 * 60, 2 * 60 + 59, range)).toBe(true);
});

test('the step rounds a value down and moves the bounds inwards', () => {
  expect(clamped('time', '10:44', '', '', 15)).toBe('10:30');
  expect(clamped('time', '08:00', '09:10', '', 15)).toBe('09:15');
  expect(clamped('time', '20:00', '', '17:50', 15)).toBe('17:45');
});

test('a step that does not fit between min and max gives way, so the value never leaves the range', () => {
  expect(clamped('time', '12:00', '10:01', '10:09', 15)).toBe('10:09');
  expect(clamped('time', '12:00', '23:55', '', 15)).toBe('23:55');
  expect(clamped('date-time', '2026-01-01T12:00', '2026-01-01T10:01', '2026-01-01T10:09', 15)).toBe('2026-01-01T10:09');
  // Past midnight 00:00 is a whole step.
  expect(clamped('time', '12:00', '23:55', '00:05', 15)).toBe('00:00');
  expect(usableStep('time', '09:10', '', 15)).toBe(15);
});

test('a locale with other months gets the Gregorian calendar, one that only counts other years keeps its own', () => {
  expect(gregorianLocale('en-US')).toBe('en-US');
  expect(gregorianLocale('th-TH')).toBe('th-TH');
  expect(new Intl.DateTimeFormat(gregorianLocale('fa-IR')).resolvedOptions().calendar).toBe('gregory');
  expect(new Intl.DateTimeFormat(gregorianLocale('en-US-u-ca-hebrew')).resolvedOptions().calendar).toBe('gregory');
});

test('the parts of a date and the current day have names in the locale', () => {
  expect(getDateFieldName('en-US', 'month')).toBe('month');
  expect(getDateFieldName('nl-NL', 'month')).toBe('maand');
  expect(getTodayName('en-US')).toBe('Today');
  expect(getTodayName('nl-NL')).toBe('Vandaag');
});
