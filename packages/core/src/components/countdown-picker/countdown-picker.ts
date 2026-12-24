import { DateValueMixin } from '../../bases/date-base';
import { timeWheels } from '../../bases/time-wheels';
import { GlassWheelBase, type GlassWheel } from '../../bases/wheel-base';
import { clampDate, datePartsOf, minutesOf, type GlassDateKind } from '../../locale/date-value';
import { formatNumber, getNumberFormat } from '../../locale/format';
import { resolveLocale } from '../../locale/resolve';

/**
 * Countdown picker (HIG "Pickers", the countdown timer mode of the date picker): a length of time in hours and minutes, up to 23:59.
 *
 * The value is `HH:mm`, for example `01:30` for one and a half hours, and so are `min` and `max`. `valueAsNumber` is the length in
 * milliseconds, ready for a timer. Without a `value` it is `00:00`, or `min` when that is set: use `min="00:01"` when a countdown
 * of nothing makes no sense.
 *
 * The units beside the wheels are written by the browser in the language of the page (`hours`, `min`).
 *
 * The picker has no label of its own: name it with `<label for>`, `aria-label` or `aria-labelledby`.
 *
 * @tagname glass-countdown-picker
 */
export class GlassCountdownPicker extends DateValueMixin(GlassWheelBase) {
  static tagName = 'glass-countdown-picker';

  protected override get dateKind(): GlassDateKind {
    return 'time';
  }

  protected override get clampsDate(): boolean {
    return true;
  }

  protected override emptyDate(): number {
    return 0;
  }

  protected override wheels(): readonly GlassWheel[] {
    const { hour, minute } = datePartsOf(this.dateValue!);
    const locale = resolveLocale(this);
    const number = (value: number) => formatNumber(value, locale);
    /** The number with its unit in words, for the names of the rows. */
    const spoken = (value: number, unit: string) => formatNumber(value, locale, { style: 'unit', unit, unitDisplay: 'long' });
    /** Only the unit, in the form that goes with the number (1 hour, 2 hours). */
    const unitOf = (value: number, unit: string, unitDisplay: 'long' | 'short') =>
      getNumberFormat(locale, { style: 'unit', unit, unitDisplay })
        .formatToParts(value)
        .filter((part) => part.type === 'unit')
        .map((part) => part.value)
        .join(' ');
    const wheels = timeWheels({
      locale,
      hour,
      minute,
      step: this.minuteStep,
      range: this.dateRange,
      day: 0,
      hourText: number,
      minuteText: number,
    });
    // One value per plural form a language can have.
    const forms = [0, 1, 2, 3, 5, 11, 21];
    return [
      {
        ...wheels.hour,
        name: (row) => spoken(row, 'hour'),
        unit: unitOf(hour, 'hour', 'long'),
        unitSizer: forms.map((value) => unitOf(value, 'hour', 'long')),
      },
      {
        ...wheels.minute,
        name: (row) => spoken(row * this.minuteStep, 'minute'),
        unit: unitOf(minute, 'minute', 'short'),
        unitSizer: forms.map((value) => unitOf(value, 'minute', 'short')),
      },
    ];
  }

  protected override selectRow(id: string, row: number): void {
    const parts = datePartsOf(this.dateValue!);
    if (id === 'hour') parts.hour = row;
    else parts.minute = row * this.minuteStep;
    this.value = this.dateText(clampDate('time', minutesOf('time', parts), this.dateRange, this.minuteStep));
  }
}
