# G6: Inter font add-on

## Goal

Offer an optional entry that loads Inter and sets the font token. Without it the system font stack stays and no font bytes ship.

## Scope

- Optional entry point that loads Inter.
- Sets the font token when imported.
- Default stays the system font stack (D: Q14).

## Out of scope

- The font token and type scale (G4b).
- The `font` setting in the config system (G3).
- Apple fonts, which are never shipped.

## Depends on

- G4b

## Decisions that apply

- Q14: apps use their own fonts; Inter is an optional add-on; system font stack by default.
- Q25: apps set an accent colour and their own font.
- Q24: one package, tree shaking drops what is unused.

## Unconfirmed items it builds on

None.

## Done when

- [ ] Importing the add-on swaps the font.
- [ ] Not importing it ships zero font bytes (checked in a test bundle).
- [ ] Side-effect-free import (D: Q24), apart from the explicit add-on import.

## Suggested names

- Branch: `feat/g06-inter-font`
- PR title: `G6: Inter font add-on`
- Thread title: `G6 Inter font add-on`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A2, configuration system](../component-registry.md#a2-configuration-system-g3)
- [Decisions](../../decisions.md)
- [hig/04 typography, icons, licensing](../../hig/04-typography-icons-licensing.md)
