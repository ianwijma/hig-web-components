/**
 * Date and time values as plain numbers (S27): the value format of the date controls, their range and their calendar maths.
 *
 * The text form is the one of the native inputs (P6, Q18): `YYYY-MM-DD` (`<input type="date">`), `HH:mm` (`type="time"`) and
 * `YYYY-MM-DDTHH:mm` (`type="datetime-local"`), always in the Gregorian calendar and always without a time zone. The number form
 * is whole minutes: since midnight for a time, since 1970-01-01T00:00 for the other two. There is no `Date` in local time in
 * between, so no clock change can move a value.
 *
 * Nothing here runs at load (D: Q24).
 */

/** What a date control holds: a day, a time of day, or both. */
export type GlassDateKind = 'date' | 'time' | 'date-time';

/** A moment taken apart. `month` is 1 to 12. */
export interface GlassDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

/** Minutes in one day. */
export const DAY_MINUTES = 1440;

/** The years a value can have. */
export const MIN_YEAR = 1;
export const MAX_YEAR = 9999;

const DATE_PATTERN = '(\\d{4})-(\\d{2})-(\\d{2})';
/** Seconds are read and dropped: a native time input can write them, a wheel cannot show them. */
const TIME_PATTERN = '(\\d{2}):(\\d{2})(?::\\d{2}(?:\\.\\d{1,3})?)?';

/** Days since 1970-01-01 of a Gregorian day. */
export function dayNumber(year: number, month: number, day: number): number {
  // `Date.UTC` reads the years 0 to 99 as 1900 to 1999, `setUTCFullYear` does not.
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return Math.round(date.getTime() / 86_400_000);
}

/** The number of days in a month (1 to 12) of a year. */
export function daysInMonth(year: number, month: number): number {
  return dayNumber(year, month + 1, 1) - dayNumber(year, month, 1);
}

/** Takes a value apart. A time has the day 1970-01-01. */
export function datePartsOf(minutes: number): GlassDateParts {
  const date = new Date(minutes * 60_000);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    hour: date.getUTCHours(),
    minute: date.getUTCMinutes(),
  };
}

/** Puts a value together. Only the parts the kind holds are used. */
export function minutesOf(kind: GlassDateKind, parts: GlassDateParts): number {
  const time = parts.hour * 60 + parts.minute;
  if (kind === 'time') return time;
  const day = dayNumber(parts.year, parts.month, parts.day) * DAY_MINUTES;
  return kind === 'date' ? day : day + time;
}

/** Reads the text form. Returns null for anything that is not a real day or time of that kind, like the native inputs. */
export function parseDateValue(kind: GlassDateKind, text: string | null | undefined): number | null {
  if (!text) return null;
  const pattern = kind === 'date' ? DATE_PATTERN : kind === 'time' ? TIME_PATTERN : `${DATE_PATTERN}[T ]${TIME_PATTERN}`;
  const match = new RegExp(`^${pattern}$`).exec(text);
  if (!match) return null;
  const numbers = match.slice(1).map(Number);
  const [year, month, day] = kind === 'time' ? [1970, 1, 1] : (numbers as [number, number, number]);
  const [hour = 0, minute = 0] = kind === 'date' ? [] : numbers.slice(-2);
  if (year < MIN_YEAR || month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month) || hour > 23 || minute > 59) return null;
  return minutesOf(kind, { year, month, day, hour, minute });
}

const pad = (value: number, length: number) => String(value).padStart(length, '0');

/** Writes the text form. */
export function formatDateValue(kind: GlassDateKind, minutes: number): string {
  const { year, month, day, hour, minute } = datePartsOf(minutes);
  const time = `${pad(hour, 2)}:${pad(minute, 2)}`;
  if (kind === 'time') return time;
  const date = `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
  return kind === 'date' ? date : `${date}T${time}`;
}

/** The time on the clock of the user, in the number form of a kind. */
export function currentDateValue(kind: GlassDateKind, now: Date = new Date()): number {
  return minutesOf(kind, {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
    hour: now.getHours(),
    minute: now.getMinutes(),
  });
}

/** The values a control allows, in the number form. Both ends are allowed values themselves. */
export interface GlassDateRange {
  min: number;
  max: number;
}

/** `min` and `max` in minutes. One that is missing or not valid is the end of the calendar (or of the day). */
function bounds(kind: GlassDateKind, min: string | null, max: string | null): GlassDateRange {
  const first = kind === 'time' ? 0 : dayNumber(MIN_YEAR, 1, 1) * DAY_MINUTES;
  const last = kind === 'time' ? DAY_MINUTES - 1 : (dayNumber(MAX_YEAR, 12, 31) + 1) * DAY_MINUTES - 1;
  const low = parseDateValue(kind, min) ?? first;
  const high = parseDateValue(kind, max) ?? last;
  return { min: low, max: kind === 'time' ? high : Math.max(low, high) };
}

/**
 * The step to use with a range: `step`, or 1 when no whole step lies between `min` and `max` (from 23:55 on with a step of 15). The range
 * is a rule of the app and the step a convenience, so the step gives way and a value never leaves the range.
 */
export function usableStep(kind: GlassDateKind, min: string | null, max: string | null, step: number): number {
  const { min: low, max: high } = bounds(kind, min, max);
  // A range past midnight always has 00:00.
  return kind === 'date' || high < low || Math.ceil(low / step) * step <= high ? step : 1;
}

/**
 * The range from the `min` and `max` texts and a step in minutes (see {@link usableStep}), moved inwards to whole steps. A `max` before
 * `min` is `min`, except for a time: there it is a range past midnight (22:00 to 02:00), like the native time input, and
 * `min` stays above `max`.
 */
export function dateRange(kind: GlassDateKind, min: string | null, max: string | null, step = 1): GlassDateRange {
  const unit = kind === 'date' ? DAY_MINUTES : step;
  const { min: lowest, max: highest } = bounds(kind, min, max);
  const low = Math.ceil(lowest / unit) * unit;
  const high = Math.floor(highest / unit) * unit;
  // Past midnight with a start in the last step of the day: it starts at 00:00.
  return kind === 'time' && low >= DAY_MINUTES ? { min: 0, max: high } : { min: low, max: high };
}

/** True when a value is in the range. A range past midnight has its gap in the middle. */
export function inDateRange(value: number, range: GlassDateRange): boolean {
  return range.min <= range.max ? value >= range.min && value <= range.max : value >= range.min || value <= range.max;
}

/** True when any value from `from` up to and including `to` is in the range. */
export function overlapsDateRange(from: number, to: number, range: GlassDateRange): boolean {
  return range.min <= range.max ? to >= range.min && from <= range.max : to >= range.min || from <= range.max;
}

/** The allowed value nearest to `value`, on a whole step (rounded down, like Apple's date picker). */
export function clampDate(kind: GlassDateKind, value: number, range: GlassDateRange, step = 1): number {
  const unit = kind === 'date' ? DAY_MINUTES : step;
  const stepped = Math.floor(value / unit) * unit;
  if (inDateRange(stepped, range)) return stepped;
  if (range.min <= range.max) return stepped < range.min ? range.min : range.max;
  // In the gap of a range past midnight: the nearer end.
  return stepped - range.max < range.min - stepped ? range.max : range.min;
}
