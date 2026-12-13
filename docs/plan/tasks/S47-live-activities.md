# S47: Live Activities

## Goal

Build the lock screen Live Activity card and the Dynamic Island in compact, minimal and expanded forms.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C7-02 | `glass-live-activity` | Live Activities | Lock screen activity card |
| C7-03 | `glass-dynamic-island` | Live Activities (Dynamic Island) | Compact, minimal, expanded island |

- `glass-live-activity` extends the Card base (B5), created in S46 with `glass-widget`; native `<article>`.
- `glass-dynamic-island` is custom (no native element); morphs between compact, minimal and expanded.
- Uses `glass-progress-bar` for activity progress.
- System experiences follow P10 (`systemApis`): in-page look-alike; real browser feature only where one exists.
- No form association. No custom events.

## Out of scope

- Widget, app icon, quick actions (S46).
- Notifications (S48), system bars (S49).
- Watch complications (S50).

## Depends on

- S46
- S41

Components used from earlier tasks: `glass-widget` C7-01 base (S46), `glass-progress-bar` C6-01 (S41).

## Decisions that apply

- P10: real browser feature where one exists, plus an in-page look-alike.
- P6: native events first; custom only if none fits, glass- prefixed.
- P16: form factor (compact, minimal, expanded) is an attribute.
- Q2: scope is everything in the HIG.
- Q12: Reduce Motion becomes a fade.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Glass levels: test against the levels G8b ships; do not add or rename levels (live activity card).

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Live activity card shows content and progress and updates with a state change.
- [ ] Island morphs between compact, minimal and expanded without losing state.
- [ ] Island has a keyboard way to expand and collapse.

## Suggested names

- Branch: `feat/s47-live-activities`
- PR title: `S47: Live Activities`
- Thread title: `S47 Live Activities`

## Sources

- [Registry tier 7](../component-registry.md#tier-7-system-experiences-16)
- [Registry B5, base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Decisions](../../decisions.md)
- [hig/06 navigation patterns](../../hig/06-components-navigation-patterns.md)
