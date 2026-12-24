# S58: Pickers 4: other calendars

## Goal

Show the months of the user's own calendar in the date pickers: Persian, Islamic and Hebrew, as Apple does.

## Scope

- The date wheels (`glass-date-wheel-picker`, S27) show the months, days and years of the calendar of the locale (`getCalendar()`), also with 13 months and with leap months.
- The same maths serves `glass-calendar` (S28) and the compact date picker (S29).
- The value stays the Gregorian text of the native inputs (D: S27-e). Only what is shown changes.
- Typed years follow the calendar that is shown, and years that start again keep their era (as S27 does for Buddhist, Japanese and Taiwanese years).
- Remove `gregorianLocale()` (`packages/core/src/locale/calendar.ts`) or keep it only as a fallback.

## Out of scope

- A value in another calendar.

## Depends on

- S27
- S28

## Decisions that apply

- S27-j: the owner chose to ship S27 with Gregorian months and to do this as its own task.
- P19: follow Apple by default.
- Q21: browser floor. `Temporal` has the calendar maths, but check that every browser of the floor has it; `Intl.DateTimeFormat` with `formatToParts` is the way without it.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

None.

## Done when

- [ ] Every changed component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Tests for `fa-IR`, `ar-SA` and `he-IL-u-ca-hebrew`: names, month lengths, a leap month, `min`, `max` and typed digits.
- [ ] S27-known-1 is removed from [open-questions.md](../../open-questions.md).

## Suggested names

- Branch: `feat/s58-date-picker-calendars`
- PR title: `S58: Pickers 4: other calendars`
- Thread title: `S58 Pickers 4: other calendars`

## Sources

- [S27](S27-wheel-pickers.md)
- [Decisions](../../decisions.md)
- [hig/05 controls](../../hig/05-components-controls.md)
