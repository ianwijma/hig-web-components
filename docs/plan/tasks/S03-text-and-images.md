# S03: Text and images

## Goal

Build text in Apple text styles, an image with fit and load fade, an avatar and a keyboard shortcut display.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C0-05 | `glass-text` | Labels / Typography | Text in an Apple text style |
| C0-08 | `glass-image` | Image views | Image with fit, corner, load fade |
| C0-13 | `glass-avatar` | extra | Person image or initials |
| C0-14 | `glass-kbd` | extra | Keyboard shortcut display (menus, tips) |

- Creates the Avatar base (B5), later reused by C9-04.
- Native elements: `<span>` (text), `<img>` (image, avatar), `<kbd>`.
- None are form-associated. No custom events.
- Avatar builds on `glass-image`, so build C0-08 first.

## Out of scope

- Menu items that show `glass-kbd` (S10).
- Tab and list uses of badges (S05).
- Monogram lockup (C9-04, later task).

## Depends on

- G25
- G26

Components used from earlier tasks: none (groundwork only).

## Decisions that apply

- P5: components are built on Lit.
- P18: avatar and kbd are kept extras.
- Q14: apps use their own fonts; no Apple fonts shipped.
- Q15: text sizes scalable by default, fixed on config.
- Q18: wrap the native element.
- Q29: no copied code.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

None.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] `glass-text` covers all Apple text styles and honours the text sizing setting.
- [ ] `glass-image` fades in on load and shows a safe state on error.
- [ ] `glass-avatar` falls back to initials.

## Suggested names

- Branch: `feat/s03-text-and-images`
- PR title: `S03: Text and images`
- Thread title: `S03 Text and images`

## Sources

- [Registry tier 0](../component-registry.md#tier-0-primitives-14)
- [Registry B5, shared base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Decisions](../../decisions.md)
- [hig/04 typography, icons, licensing](../../hig/04-typography-icons-licensing.md)
- [hig/05 components: controls](../../hig/05-components-controls.md)
