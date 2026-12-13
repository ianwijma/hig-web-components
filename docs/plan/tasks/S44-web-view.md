# S44: Content 1: web view

## Goal

Build the web view: an embedded page with a load state. It comes after Progress because it uses the progress bar.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C3-16 | `glass-web-view` | Web views | Embedded page with load state |

- Wraps native `<iframe>` (Q18); load state shown with `glass-progress-bar`.
- No new shared base class (B5). No form association. No glass.
- Native events only (iframe `load`, `error`); no custom events.
- Sandbox and `allow` defaults are a build-time note in the CEM, not decided here.

## Out of scope

- Charts (S45).
- Progress bar itself (S41).
- Browser chrome around the page (toolbars S32).

## Depends on

- S41

Components used from earlier tasks: `glass-progress-bar` C6-01 (S41).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P7: placed after S41 because C3-16 needs C6-01.
- Q18: wrap the native element.
- Q12: Reduce Motion becomes a fade.
- Q21: browser floor Safari 26.2, Chrome 135, Firefox 147.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

None.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Load, loading and error states are visible and announced.
- [ ] Progress bar shows while the page loads and fades out after.
- [ ] Accessible name and title for the embedded frame are required in the CEM.

## Suggested names

- Branch: `feat/s44-web-view`
- PR title: `S44: Content 1: web view`
- Thread title: `S44 Content 1: web view`

## Sources

- [Registry tier 3](../component-registry.md#tier-3-containers-and-layout-18)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Registry build order](../component-registry.md#build-order-d-p7)
- [Decisions](../../decisions.md)
- [hig/06 navigation patterns](../../hig/06-components-navigation-patterns.md)
