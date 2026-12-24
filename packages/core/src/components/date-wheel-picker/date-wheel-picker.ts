import type { PropertyDeclaration, PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { DateValueMixin } from '../../bases/date-base';
import { timeWheels } from '../../bases/time-wheels';
import { GlassWheelBase, type GlassWheel } from '../../bases/wheel-base';
import { devWarn } from '../../config/dev';
import { getCalendar, getDateFieldName, getTodayName } from '../../locale/calendar';
import {
  DAY_MINUTES,
  MAX_YEAR,
  MIN_YEAR,
  clampDate,
  datePartsOf,
  dayNumber,
  daysInMonth,
  minutesOf,
  overlapsDateRange,
  parseDateValue,
  type GlassDateKind,
} from '../../locale/date-value';
import { getDateTimeFormat } from '../../locale/format';

/** What the date wheel picker lets the user choose. */
export type GlassDateWheelPickerMode = 'date' | 'time' | 'date-time';

const MODES: readonly GlassDateWheelPickerMode[] = ['date', 'time', 'date-time'];

/** A day in the number form of a date, for a text that only needs a month, a day or a time. 2000 is a leap year. */
const SAMPLE_YEAR = 2000;

/** Years for the width of the year wheel: one in each modern era, with two digits where the era got that far. */
const SAMPLE_YEARS: readonly number[] = [1900, 1920, 1950, 2000, 2028, 2030];

/** Calendars whose years start again with each era. */
const ERA_CALENDARS: readonly string[] = ['japanese', 'roc'];

/**
 * Date and time picker with turning wheels (HIG "Pickers", the wheels style of the date picker).
 *
 * `mode` picks the wheels and the format of `value`, `min` and `max`, which is the one of the matching native input:
 *
 * | `mode` | Wheels | Value |
 * |---|---|---|
 * | `date` (default) | month, day, year | `2026-12-24` |
 * | `time` | hour, minute, AM/PM | `17:30` |
 * | `date-time` | day, hour, minute, AM/PM | `2026-12-24T17:30` |
 *
 * The locale (`lang`) decides the order of the wheels, the names, the digits and whether there is an AM/PM wheel. Force a 24-hour clock with
 * `lang="en-US-u-hc-h23"`. The value stays Gregorian, without a time zone, whatever is shown.
 *
 * There is always a value, like in Apple's date picker: without a (valid) one it is the time on the user's clock when it is first read, and a value outside `min` and
 * `max` moves to the nearest one inside. Days, hours and minutes outside the range are grey and the wheel does not stop on them. The 31st
 * becomes the 30th when the month changes to one with 30 days.
 *
 * The picker has no label of its own: name it with `<label for>`, `aria-label` or `aria-labelledby`. The wheels are named in the
 * language of the page by the browser.
 *
 * @tagname glass-date-wheel-picker
 */
export class GlassDateWheelPicker extends DateValueMixin(GlassWheelBase) {
  static tagName = 'glass-date-wheel-picker';

  /** What the user chooses: a `date`, a `time` or both (`date-time`). */
  @property({ reflect: true })
  accessor mode: GlassDateWheelPickerMode = 'date';

  /** The clock at the first read without a value, per mode, so the value does not change while the picker is open. */
  #now: { mode: string; minutes: number } | null = null;

  /** The texts that give the wheel of days its width, per locale. */
  #daySamples: { locale: string; texts: readonly string[] } | null = null;

  protected override get dateKind(): GlassDateKind {
    return MODES.includes(this.mode) ? this.mode : 'date';
  }

  protected override get clampsDate(): boolean {
    return true;
  }

  protected override emptyDate(): number {
    const mode = this.dateKind;
    if (this.#now?.mode !== mode) this.#now = { mode, minutes: this.currentDate() };
    return this.#now.minutes;
  }

  /** A `mode` set from code changes the value the form sees in the same task. */
  override requestUpdate(name?: PropertyKey, oldValue?: unknown, options?: PropertyDeclaration): void {
    super.requestUpdate(name, oldValue, options);
    if (name === 'mode' && this.hasUpdated) this.syncFormState();
  }

  protected override willUpdate(changed: PropertyValues): void {
    if (changed.has('mode') && !MODES.includes(this.mode)) devWarn(`Invalid mode "${this.mode}" on <${this.localName}>. It is used as "date".`);
    super.willUpdate(changed);
  }

  protected override wheels(): readonly GlassWheel[] {
    if (this.dateKind === 'date') return this.#dateWheels();
    if (this.dateKind === 'time') return this.#timeWheels();
    return [this.#dayWheel(), ...this.#timeWheels()];
  }

  /** The order of the parts of a date or time in the locale. */
  #order(options: Intl.DateTimeFormatOptions): string[] {
    return getDateTimeFormat(this.dateLocale, options)
      .formatToParts(0)
      .map((part) => part.type);
  }

  /** One part of a formatted value, for example the digits of the hour in `09:05`. */
  #part(minutes: number, options: Intl.DateTimeFormatOptions, type: Intl.DateTimeFormatPartTypes): string {
    const parts = getDateTimeFormat(this.dateLocale, { ...options, timeZone: 'UTC' }).formatToParts(minutes * 60_000);
    return parts.find((part) => part.type === type)?.value ?? '';
  }

  /**
   * The year of a day in the locale. The name of the era stays where the years start again with each era (Japanese, Taiwanese): "2" alone
   * is 1990 and 2020 there. The Buddhist calendar has one era, so its name is left out.
   */
  #yearText(day: number): string {
    const eras = ERA_CALENDARS.includes(getCalendar(this.dateLocale));
    return getDateTimeFormat(this.dateLocale, { year: 'numeric', timeZone: 'UTC' })
      .formatToParts(day * DAY_MINUTES * 60_000)
      .filter((part) => eras || part.type !== 'era')
      .map((part) => part.value)
      .join('')
      .trim();
  }

  /** The number of the year of a day in the calendar of the locale: 2567 for 2024 in the Buddhist one. In plain digits. */
  #shownYear(day: number): number {
    const parts = getDateTimeFormat(`en-u-ca-${getCalendar(this.dateLocale)}-nu-latn`, { year: 'numeric', timeZone: 'UTC' }).formatToParts(day * DAY_MINUTES * 60_000);
    return Number(parts.find((part) => part.type === 'year')?.value);
  }

  /** Month, day and year, in the order of the locale. */
  #dateWheels(): GlassWheel[] {
    const { year, month, day } = datePartsOf(this.dateValue!);
    const range = this.dateRange;
    const locale = this.dateLocale;
    const at = (y: number, m: number, d: number) => dayNumber(y, m, d) * DAY_MINUTES;
    // This day in another year. An era can start in the middle of a year.
    const inYear = (y: number) => dayNumber(y, month, Math.min(day, daysInMonth(y, month)));
    const shown = this.#shownYear(inYear(year));
    const wheels: Record<string, GlassWheel> = {
      year: {
        id: 'year',
        label: getDateFieldName(locale, 'year'),
        first: datePartsOf(range.min).year,
        last: datePartsOf(range.max).year,
        selected: year,
        align: 'start',
        text: (row) => this.#yearText(inYear(row)),
        sizer: SAMPLE_YEARS.map((row) => this.#yearText(dayNumber(row, 1, 1))),
        digits: {
          length: 4,
          // A year has four digits, except in a calendar that started late: 113 or 6.
          exact: shown > 999,
          // The user types the year they see. In a calendar with eras: a year of the era that is shown. The years before the first Taiwanese
          // one count backwards, so the other direction is tried too.
          row: (typed) =>
            [year + typed - shown, year + shown - typed].find((row) => row >= MIN_YEAR && row <= MAX_YEAR && this.#shownYear(inYear(row)) === typed),
        },
        ends: !!(this.min && this.max),
      },
      month: {
        id: 'month',
        label: getDateFieldName(locale, 'month'),
        first: 1,
        last: 12,
        selected: month,
        wrap: true,
        align: 'start',
        text: (row) => this.formatDatePart(at(SAMPLE_YEAR, row, 1), { month: 'long' }),
        disabled: (row) => !overlapsDateRange(at(year, row, 1), at(year, row, daysInMonth(year, row)), range),
        digits: { length: 2, row: (value) => value },
      },
      day: {
        id: 'day',
        label: getDateFieldName(locale, 'day'),
        first: 1,
        last: 31,
        selected: day,
        wrap: true,
        align: 'end',
        text: (row) => this.formatDatePart(at(SAMPLE_YEAR, 1, row), { day: 'numeric' }),
        disabled: (row) => row > daysInMonth(year, month) || !this.isDateAllowed(at(year, month, row)),
        digits: { length: 2, row: (value) => value },
      },
    };
    return this.#order({ year: 'numeric', month: 'long', day: 'numeric' }).flatMap((type) => wheels[type] ?? []);
  }

  /** Every day from `min` to `max` in one wheel. */
  #dayWheel(): GlassWheel {
    const range = this.dateRange;
    const today = Math.floor(this.currentDate() / DAY_MINUTES);
    const locale = this.dateLocale;
    const short = (row: number) => this.formatDatePart(row * DAY_MINUTES, { weekday: 'short', month: 'short', day: 'numeric' });
    const text = (row: number) => (row === today ? getTodayName(locale) : short(row));
    // Every weekday in every month, on a day with two digits: the widest day is one of these. Kept: this runs for every row that passes.
    if (this.#daySamples?.locale !== locale) {
      const samples = Array.from({ length: 12 * 7 }, (_, index) => short(dayNumber(SAMPLE_YEAR, Math.floor(index / 7) + 1, 20 + (index % 7))));
      this.#daySamples = { locale, texts: [getTodayName(locale), ...samples] };
    }
    return {
      id: 'date',
      label: getDateFieldName(locale, 'day'),
      first: Math.floor(range.min / DAY_MINUTES),
      last: Math.floor(range.max / DAY_MINUTES),
      selected: Math.floor(this.dateValue! / DAY_MINUTES),
      align: 'end',
      text,
      // The year is not shown, so it is added for a screen reader. The name starts with the text, for voice control (WCAG 2.5.3).
      name: (row) => `${text(row)}, ${this.#yearText(row)}`,
      sizer: this.#daySamples.texts,
      ends: !!(this.min && this.max),
    };
  }

  /** Hour, minute and, in a locale with a 12-hour clock, AM/PM. */
  #timeWheels(): GlassWheel[] {
    const value = this.dateValue!;
    const { hour, minute } = datePartsOf(value);
    const day = Math.floor(value / DAY_MINUTES) * DAY_MINUTES;
    const locale = this.dateLocale;
    const clock: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' };
    const order = this.#order(clock);
    const halves = order.includes('dayPeriod');
    const time = timeWheels({
      locale,
      hour,
      minute,
      step: this.minuteStep,
      range: this.dateRange,
      day,
      hourText: (row) => this.#part(row * 60, clock, 'hour'),
      minuteText: (row) => this.#part(row, clock, 'minute'),
    });
    const half = hour < 12 ? 0 : 1;
    const wheels: Record<string, GlassWheel> = {
      hour: halves
        ? {
            ...time.hour,
            ltr: true,
            // "5" alone does not say which half of the day it is in.
            name: (row) => `${this.#part(row * 60, clock, 'hour')} ${this.#part(row * 60, clock, 'dayPeriod')}`,
            // A typed hour stays in the same half of the day; 13 and up say which half they mean.
            digits: { length: 2, row: (typed) => (typed > 12 ? typed : typed === 0 ? undefined : (typed % 12) + half * 12) },
          }
        : { ...time.hour, ltr: true },
      minute: { ...time.minute, ltr: true },
      dayPeriod: {
        id: 'dayPeriod',
        label: getDateFieldName(locale, 'dayPeriod'),
        first: 0,
        last: 1,
        selected: half,
        align: 'start',
        text: (row) => this.#part(row * 720, clock, 'dayPeriod'),
        disabled: (row) => !overlapsDateRange(day + row * 720, day + row * 720 + 719, this.dateRange),
      },
    };
    return order.flatMap((type) => wheels[type] ?? []);
  }

  protected override selectRow(id: string, row: number): void {
    const parts = datePartsOf(this.dateValue!);
    if (id === 'year') parts.year = row;
    else if (id === 'month') parts.month = row;
    else if (id === 'day') parts.day = row;
    else if (id === 'hour') parts.hour = row;
    else if (id === 'minute') parts.minute = row * this.minuteStep;
    else if (id === 'dayPeriod') parts.hour = (parts.hour % 12) + row * 12;
    else Object.assign(parts, datePartsOf(row * DAY_MINUTES), { hour: parts.hour, minute: parts.minute });
    parts.day = Math.min(parts.day, daysInMonth(parts.year, parts.month));
    this.value = this.dateText(clampDate(this.dateKind, minutesOf(this.dateKind, parts), this.dateRange, this.minuteStep));
  }

  /** The browser restores the text of the value. A state of another mode is not a value here and is left out. */
  override formStateRestoreCallback(state: string | File | FormData | null, mode: 'restore' | 'autocomplete'): void {
    if (typeof state === 'string' && parseDateValue(this.dateKind, state) !== null) super.formStateRestoreCallback(state, mode);
  }
}
