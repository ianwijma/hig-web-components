# G12b: Roving focus, listbox and key maps

## Goal

Build the roving focus and listbox engine, typeahead, shared key maps and invokers through native `commandfor` and `command`.

## Scope

- Roving focus engine.
- Listbox engine.
- Typeahead.
- Shared key maps.
- Invokers via native `commandfor` / `command` (D: P6).

## Out of scope

- Press, hover and focus ring (G12a).
- TV spatial focus engine (G28).
- Popover and dialog layers (G15a, G15b).
- The components that use the engine (lists, menus, tabs).

## Depends on

- G12a

## Decisions that apply

- P6: native events first; invokers use `commandfor` / `command`.
- P11: keyboard alternatives for every gesture.
- Q18: wrap native elements where one exists.
- Q21: browser floor Safari 26.2, Chrome 135, Firefox 147.

## Unconfirmed items it builds on

None.

## Done when

- [ ] A listbox-like test element passes keyboard tests.
- [ ] The same element passes pointer tests.
- [ ] Typeahead jumps to a matching item.
- [ ] An invoker opens a target through `commandfor` / `command` with native events only.
- [ ] Side-effect-free import (D: Q24).

## Suggested names

- Branch: `feat/g12b-roving-listbox`
- PR title: `G12b: Roving focus, listbox and key maps`
- Thread title: `G12b Roving focus, listbox and key maps`

## Sources

- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Registry A5, events](../component-registry.md#a5-events-d-p6-p17)
- [Decisions](../../decisions.md)
- [hig/05 components, controls](../../hig/05-components-controls.md)
- [hig/06 components, navigation, patterns](../../hig/06-components-navigation-patterns.md)
