# S43: Messages

## Goal

Build the empty state, the toast and the inline banner, with the shared message base.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C6-09 | `glass-empty-state` | Feedback pattern (unavailable content) | Explains why nothing is shown |
| C6-10 | `glass-toast` | extra (not in HIG) | Short non-blocking message |
| C6-11 | `glass-banner` | extra | Inline page message (info, warning, error) |

- Creates the Message base (B5) for C6-10 and C6-11; S48 reuses it for C7-04 and C7-05.
- Native elements: `<section>` (empty state), `popover=manual` + live region (toast), `<div role=status>` (banner).
- Toast uses G15 popover and G14 announcer; swipe to dismiss uses G16.
- No form association. No custom events (native `toggle`, `beforetoggle`).

## Out of scope

- Notification banner, list item and stack (S48).
- Popover base (S09) and alerts (S12).

## Depends on

- S03
- S06

Components used from earlier tasks: `glass-text` C0-05 (S03), `glass-icon-button` C1-02 (S06), `glass-button` C1-01 and `glass-tabler-icon` C0-03 and `glass-surface` C0-01 (used, not built; pilot G24a, G24b).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P8: non-HIG extras are shipped and marked "extra" (toast).
- P18: banner is a kept extra.
- Q12: Reduce Motion becomes a fade; dragging still follows the finger.
- P14: variants are separate tags.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Glass levels: test against the levels G8b ships; do not add or rename levels (toast).
- Glass over glass: toast can sit over other glass.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Toast is announced by a live region and can be dismissed by keyboard and swipe.
- [ ] Banner supports info, warning and error through attributes.
- [ ] Empty state shows icon, title, text and an action button.

## Suggested names

- Branch: `feat/s43-messages`
- PR title: `S43: Messages`
- Thread title: `S43 Messages`

## Sources

- [Registry tier 6](../component-registry.md#tier-6-status-and-feedback-11)
- [Registry B5, base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Decisions](../../decisions.md)
- [hig/05 components and controls](../../hig/05-components-controls.md)
