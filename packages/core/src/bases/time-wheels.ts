/**
 * The hour and minute wheels the date wheel picker and the countdown picker share (S27). Pure: nothing runs at load (D: Q24).
 */
import { getDateFieldName } from '../locale/calendar';
import { overlapsDateRange, type GlassDateRange } from '../locale/date-value';
import type { GlassWheel } from './wheel-base';

/** What the two wheels are made from. */
export interface TimeWheelOptions {
  /** The locale of the names. */
  locale: string;
  /** The hour now, 0 to 23. */
  hour: number;
  /** The minute now, 0 to 59. */
  minute: number;
  /** The step of the minutes. */
  step: number;
  /** The allowed values. */
  range: GlassDateRange;
  /** The start of the day the hours belong to, in minutes. 0 for a plain time. */
  day: number;
  /** The text of an hour, 0 to 23. */
  hourText(hour: number): string;
  /** The text of a minute, 0 to 59. */
  minuteText(minute: number): string;
}

/** The hour (rows 0 to 23) and minute (one row per step) wheels. An hour or minute without an allowed value is disabled. */
export function timeWheels(options: TimeWheelOptions): { hour: GlassWheel; minute: GlassWheel } {
  const { locale, hour, minute, step, range, day } = options;
  return {
    hour: {
      id: 'hour',
      label: getDateFieldName(locale, 'hour'),
      first: 0,
      last: 23,
      selected: hour,
      wrap: true,
      align: 'end',
      text: options.hourText,
      disabled: (row) => !overlapsDateRange(day + row * 60, day + row * 60 + 59, range),
      digits: { length: 2, row: (value) => value },
    },
    minute: {
      id: 'minute',
      label: getDateFieldName(locale, 'minute'),
      first: 0,
      last: 60 / step - 1,
      selected: Math.floor(minute / step),
      wrap: true,
      align: 'end',
      text: (row) => options.minuteText(row * step),
      disabled: (row) => !overlapsDateRange(day + hour * 60 + row * step, day + hour * 60 + row * step, range),
      digits: { length: 2, row: (value) => (value % step === 0 ? value / step : undefined) },
    },
  };
}
