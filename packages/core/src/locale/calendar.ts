import { cached, normalizeLocale, type LazyCache } from './cache';
import { getDateTimeFormat } from './format';

/** A day of the week, numbered like `Intl` week info: 1 is Monday, 7 is Sunday. */
export type GlassWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** One entry of {@link getWeekdays}. */
export interface GlassWeekdayName {
  /** Day number, 1 (Monday) to 7 (Sunday). */
  day: GlassWeekday;
  /** The name of the day in the locale. */
  name: string;
}

/** The part of `Intl.Locale` week info that is used here. */
interface WeekInfo {
  firstDay?: number;
}

type LocaleWithWeekInfo = Intl.Locale & {
  getWeekInfo?: () => WeekInfo;
  weekInfo?: WeekInfo;
};

// Fallback for a browser without `Intl.Locale` week info (older Firefox). Data is from CLDR `firstDay`.
// Regions that are not in a list start on Monday.
const SUNDAY_REGIONS =
  'AG AS BD BR BS BT BW BZ CA CO DM DO ET GT GU HK HN ID IL IN JM JP KE KH KR LA MH MM MO MT MX MZ NI NP PA PE PH PK PR PT PY SA SG SV TH TT TW UM US VE VI WS YE ZA ZW';
const SATURDAY_REGIONS = 'AE AF BH DJ DZ EG IQ IR JO KW LY OM QA SD SY';
const FRIDAY_REGIONS = 'MV';

const weekdayNames: LazyCache<GlassWeekdayName[]> = {};

const FIRST_DAY_KEYWORDS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

/**
 * The first weekday from the small CLDR table, for a browser without `Intl.Locale` week info.
 * A `-u-fw-` extension (`en-US-u-fw-mon`) wins over the table. Exported for tests, not part of the package entry.
 */
export function fallbackFirstDay(locale: Intl.Locale): GlassWeekday {
  const keyword = /-u-(?:[^-]+-)*?fw-([a-z]{3})(?=-|$)/.exec(locale.toString().split('-x-')[0]!)?.[1];
  const keywordDay = keyword ? FIRST_DAY_KEYWORDS.indexOf(keyword) : -1;
  if (keywordDay >= 0) return (keywordDay + 1) as GlassWeekday;
  const region = locale.maximize().region ?? '';
  if (!region) return 1;
  const has = (list: string) => list.split(' ').includes(region);
  if (has(SUNDAY_REGIONS)) return 7;
  if (has(SATURDAY_REGIONS)) return 6;
  if (has(FRIDAY_REGIONS)) return 5;
  return 1;
}

/**
 * Returns the calendar a locale uses, for example `gregory`, `buddhist` or `islamic-umalqura`.
 * A `-u-ca-` extension on the tag wins over the default of the locale.
 */
export function getCalendar(locale: string): string {
  return getDateTimeFormat(locale).resolvedOptions().calendar;
}

/**
 * Returns the first day of the week of a locale: 1 is Monday, 7 is Sunday.
 * Uses `Intl.Locale` week info and falls back to a small CLDR table where it is missing.
 *
 * @example
 * getFirstWeekday('en-US'); // 7
 * getFirstWeekday('nl-NL'); // 1
 */
export function getFirstWeekday(locale: string): GlassWeekday {
  const intlLocale = new Intl.Locale(normalizeLocale(locale)) as LocaleWithWeekInfo;
  const info = typeof intlLocale.getWeekInfo === 'function' ? intlLocale.getWeekInfo() : intlLocale.weekInfo;
  const firstDay = info?.firstDay;
  if (typeof firstDay === 'number' && firstDay >= 1 && firstDay <= 7) return firstDay as GlassWeekday;
  return fallbackFirstDay(intlLocale);
}

/**
 * Returns the seven weekday names of a locale in the order of its week, starting on its first weekday.
 *
 * @param width How long the names are: `long` (Monday), `short` (Mon) or `narrow` (M).
 */
export function getWeekdays(locale: string, width: 'long' | 'short' | 'narrow' = 'long'): GlassWeekdayName[] {
  const tag = normalizeLocale(locale);
  const key = `${tag}|${width}`;
  // Fresh array on each call, so a caller cannot change the cached one.
  return cached(weekdayNames, key, () => {
    const format = getDateTimeFormat(tag, { weekday: width, timeZone: 'UTC' });
    const first = getFirstWeekday(tag);
    const names: GlassWeekdayName[] = [];
    for (let offset = 0; offset < 7; offset++) {
      const day = (((first - 1 + offset) % 7) + 1) as GlassWeekday;
      // 2024-01-01 is a Monday, so day `n` is January `n`.
      names.push({ day, name: format.format(Date.UTC(2024, 0, day)) });
    }
    return names;
  }).map((entry) => ({ ...entry }));
}
