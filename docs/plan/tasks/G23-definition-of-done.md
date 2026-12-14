# G23: Definition of done

## Goal

Put the per-component checklist (registry A4) into the repo and into the pull request template, so every component task is judged the same way.

## Scope

- Per-component checklist from registry A4, stored in the repo.
- Checklist linked from the pull request template.

## Out of scope

- Changing the checklist items (owner decision).
- Storybook, tests and manifest tooling (G20, G21, G22).
- Applying the checklist to real components (G24a onward).

## Depends on

- G20
- G21
- G22

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P14: variants are separate tags.
- Q18: inputs wrap native inputs.
- Q19: value controls work in a normal HTML form.
- Q29: no copied code.
- Q30: every glass component supports all three renderers.

## Unconfirmed items it builds on

None.

## Done when

- [x] Checklist is in the repo and matches A4.
- [x] The pull request template links the checklist.
- [x] Each item names where it is checked (G20, G21, G22 or by hand).

## Suggested names

- Branch: `feat/g23-definition-of-done`
- PR title: `G23: Definition of done`
- Thread title: `G23 Definition of done`

## Sources

- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Registry A1, task list](../component-registry.md#a1-task-list)
- [Decisions](../../decisions.md)
