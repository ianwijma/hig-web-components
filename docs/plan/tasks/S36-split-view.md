# S36: Sidebar and split 1: split view

## Goal

Build the split view, its panes and the inspector. Create the Pane base.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C5-13 | `glass-split-view` | Split views | 2 or 3 columns, collapses to stack |
| C5-14 | `glass-split-pane` | Split views (pane) | One column with min/max width |
| C5-15 | `glass-inspector` | Panels / Split views (inspector) | Trailing detail pane |

- Create the Pane base (B5): C5-14, C5-15.
- Split view is a custom grid; divider drag with keyboard alternative (APG window splitter, P11).
- Collapses to a stack in compact width (G17, G18).
- Native elements: `<section>` (pane), `<aside>` (inspector). Not form-associated. No custom events.

## Out of scope

- Sidebar and sidebar items (S37).
- App shells (later task).

## Depends on

- G25
- G26

Components used from earlier tasks: none from S tasks. Needs G16, G17, G18.

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P11: gestures on by default, with keyboard alternatives.
- P14: one tag per variant.
- P3: default platform is automatic.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

None.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Divider drag respects min and max width and has key alternatives.
- [ ] Columns collapse to a stack in compact width and restore.
- [ ] Inspector shows and hides with enter/exit motion.

## Suggested names

- Branch: `feat/s36-split-view`
- PR title: `S36: Sidebar and split 1: split view`
- Thread title: `S36 Sidebar and split 1: split view`

## Sources

- [Registry tier 5](../component-registry.md#tier-5-navigation-and-app-structure-24)
- [Registry B5, base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Decisions](../../decisions.md)
- [hig/06 navigation and patterns](../../hig/06-components-navigation-patterns.md)
