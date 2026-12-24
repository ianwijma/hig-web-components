import type { PropertyDeclaration, PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { devWarn } from '../config/dev';
import { GlassElement } from '../glass-element';
import { gregorianLocale } from '../locale/calendar';
import {
  clampDate,
  currentDateValue,
  dateRange,
  formatDateValue,
  inDateRange,
  parseDateValue,
  usableStep,
  type GlassDateKind,
  type GlassDateRange,
} from '../locale/date-value';
import { formatDate } from '../locale/format';
import { resolveLocale } from '../locale/resolve';
import { FormAssociatedMixin, type GlassFormAssociated } from '../mixins/form-associated';

/**
 * Public and protected surface of {@link DateValueMixin}.
 *
 * This is an ambient class (it emits no code). It exists so the declaration build can
 * describe the mixin's protected members, which a class expression cannot do (TS4094).
 *
 * @attr {string} min - Earliest value, in the format of `value`.
 * @attr {string} max - Latest value, in the format of `value`.
 * @attr {number} minute-interval - Step of the minutes. It must divide 60.
 */
export declare abstract class GlassDateValue extends GlassFormAssociated {
  /** Earliest value, in the format of `value`. Empty for no limit. */
  min: string;
  /** Latest value, in the format of `value`. Empty for no limit. */
  max: string;
  /** Step of the minutes. It must divide 60; anything else counts as 1. */
  minuteInterval: number;
  /** The value as a number, like `valueAsNumber` of the native inputs: milliseconds since midnight (time) or since 1970-01-01 (UTC). `NaN` without a value. */
  readonly valueAsNumber: number;
  /** Hook: what the control holds. Default `date`. */
  protected get dateKind(): GlassDateKind;
  /** Hook: true when a value outside the range is moved into it, false when it is kept. Default false, like a native input. */
  protected get clampsDate(): boolean;
  /** Hook: the value of a control without a (valid) one, or null for none. Default null, like a native input. */
  protected emptyDate(): number | null;
  /** The current value in minutes (see `locale/date-value.ts`), or null without one. */
  protected get dateValue(): number | null;
  /** `min` and `max` in minutes, on whole steps of `minuteInterval`. */
  protected get dateRange(): GlassDateRange;
  /** The step of the minutes that is used: `minuteInterval` when it divides 60 and a whole step lies between `min` and `max`, else 1. */
  protected get minuteStep(): number;
  /** The locale the parts of the value are formatted with: the one of the element, with a calendar that has Gregorian months. */
  protected get dateLocale(): string;
  /** Formats a value in minutes with `Intl.DateTimeFormat` options, in {@link dateLocale}. */
  protected formatDatePart(minutes: number, options: Intl.DateTimeFormatOptions): string;
  /** The text form of a value in minutes. */
  protected dateText(minutes: number): string;
  /** The time on the user's clock, in minutes. */
  protected currentDate(): number;
  /** True when a value in minutes is allowed by `min` and `max`. */
  protected isDateAllowed(minutes: number): boolean;
}

/** The mixin result: the base class plus the date surface. */
export type DateValueConstructor<T extends abstract new (...args: any[]) => GlassFormAssociated> = T &
  (abstract new (...args: any[]) => GlassDateValue);

/**
 * The Date base (B5) as a mixin over a form-associated element: value format, `min`, `max`, `minute-interval` and locale formatting.
 * It is a mixin, because the wheels need it together with the Wheel base; {@link GlassDateBase} is the plain class.
 *
 * The value has the text format of the native inputs: `YYYY-MM-DD`, `HH:mm` or `YYYY-MM-DDTHH:mm`, by `dateKind`. It is always
 * Gregorian and has no time zone, whatever the locale shows. Text that is not a real date reads as no value, as in a native input.
 *
 * For a subclass: override `dateKind`, `clampsDate` and `emptyDate()`; work with `dateValue` and `dateRange` in minutes, and
 * write back with `this.value = this.dateText(minutes)`.
 *
 * @attr {string} min - Earliest value, in the format of `value`.
 * @attr {string} max - Latest value, in the format of `value`.
 * @attr {number} minute-interval - Step of the minutes. It must divide 60.
 */
export function DateValueMixin<T extends abstract new (...args: any[]) => GlassFormAssociated>(Base: T): DateValueConstructor<T> {
  abstract class DateValueElement extends Base {
    /** Earliest value, in the format of `value`. Empty for no limit. */
    @property()
    accessor min = '';

    /** Latest value, in the format of `value`. Empty for no limit. */
    @property()
    accessor max = '';

    /** Step of the minutes. It must divide 60; anything else counts as 1. */
    @property({ type: Number, attribute: 'minute-interval' })
    accessor minuteInterval = 1;

    /** The value as a number, like `valueAsNumber` of the native inputs: milliseconds since midnight (time) or since 1970-01-01 (UTC). `NaN` without a value. */
    get valueAsNumber(): number {
      const minutes = this.dateValue;
      return minutes === null ? Number.NaN : minutes * 60_000;
    }

    protected get dateKind(): GlassDateKind {
      return 'date';
    }

    protected get clampsDate(): boolean {
      return false;
    }

    protected emptyDate(): number | null {
      return null;
    }

    protected get dateValue(): number | null {
      return parseDateValue(this.dateKind, this.value);
    }

    protected get dateRange(): GlassDateRange {
      return dateRange(this.dateKind, this.min, this.max, this.minuteStep);
    }

    protected get minuteStep(): number {
      const step = this.minuteInterval;
      return Number.isInteger(step) && step > 0 && 60 % step === 0 ? usableStep(this.dateKind, this.min, this.max, step) : 1;
    }

    protected get dateLocale(): string {
      return gregorianLocale(resolveLocale(this));
    }

    protected formatDatePart(minutes: number, options: Intl.DateTimeFormatOptions): string {
      return formatDate(minutes * 60_000, this.dateLocale, { ...options, timeZone: 'UTC' });
    }

    protected dateText(minutes: number): string {
      return formatDateValue(this.dateKind, minutes);
    }

    protected currentDate(): number {
      return currentDateValue(this.dateKind);
    }

    protected isDateAllowed(minutes: number): boolean {
      return inDateRange(minutes, this.dateRange);
    }

    /** Text that is not a date is no value. */
    protected override sanitizeValue(raw: string): string {
      let minutes = parseDateValue(this.dateKind, raw) ?? this.emptyDate();
      if (minutes === null) return '';
      if (this.clampsDate) minutes = clampDate(this.dateKind, minutes, this.dateRange, this.minuteStep);
      return this.dateText(minutes);
    }

    /** `min`, `max` and `minute-interval` set from code change the value the form sees in the same task, like a native control. */
    override requestUpdate(name?: PropertyKey, oldValue?: unknown, options?: PropertyDeclaration): void {
      super.requestUpdate(name, oldValue, options);
      if ((name === 'min' || name === 'max' || name === 'minuteInterval') && this.hasUpdated) this.syncFormState();
    }

    protected override willUpdate(changed: PropertyValues): void {
      super.willUpdate(changed);
      if (changed.has('minuteInterval') && !(Number.isInteger(this.minuteInterval) && this.minuteInterval > 0 && 60 % this.minuteInterval === 0)) {
        devWarn(`<${this.localName}> minute-interval must divide 60. ${this.minuteInterval} is used as 1.`);
      }
    }
  }
  return DateValueElement as unknown as DateValueConstructor<T>;
}

/**
 * The Date base (B5) as a class: a form-associated element with the date value of {@link DateValueMixin}. For the date controls that
 * are not wheels (the calendar and the clock of S28, the compact pickers of S29). It is abstract and has no tag.
 */
export abstract class GlassDateBase extends DateValueMixin(FormAssociatedMixin(GlassElement)) {}
