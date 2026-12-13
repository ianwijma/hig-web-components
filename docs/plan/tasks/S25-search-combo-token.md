# S25: Search and text 1: search, combo box and token field

## Goal

Build the search field, combo box and token field on the Text input base from S08.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C2-04 | `glass-search-field` | Search fields | Search input with cancel and tokens |
| C2-14 | `glass-combo-box` | Combo boxes | Text field plus suggestion list |
| C2-15 | `glass-token-field` | Token fields | Text turned into removable tokens |

- Extend the Text input base (B5, created in S08) for C2-04 and C2-14.
- Search field wraps `<input type=search>`; combo box wraps `<input>` plus a custom listbox; token field is custom (no native token input).
- All form-associated (D: Q19).
- Native events: `input`, `change`, `invalid`. No custom events.
- Used, not built: `glass-surface` (C0-01, pilot).

## Out of scope

- Search bar and scope bar in toolbars (S38), search tab (S35).
- Command palette (S31).

## Depends on

- S07
- S08

Components used from earlier tasks: C1-11 `glass-text-field` base (S08), C1-10 `glass-chip` (S07), C0-01 `glass-surface` (G24a). Needs the roving focus and listbox engine G12b and popover G15a.

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- Q18: wrap native inputs; custom only where the browser one cannot be styled.
- Q19: value controls work in a normal HTML form.
- P14: one tag per variant.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Q7: Reduce Transparency and Increase Contrast.
- Glass levels (search field in bars, combo list): test against the levels G8b ships; do not add or rename levels.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Search field clears and cancels with keyboard and pointer.
- [ ] Combo box follows the APG combobox pattern.
- [ ] Token field adds and removes tokens by keyboard.

## Suggested names

- Branch: `feat/s25-search-combo-token`
- PR title: `S25: Search and text 1: search, combo box and token field`
- Thread title: `S25 Search and text 1: search, combo box and token field`

## Sources

- [Registry tier 2](../component-registry.md#tier-2-value-and-special-inputs-19)
- [Registry B5, base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Decisions](../../decisions.md)
- [hig/05 controls](../../hig/05-components-controls.md)
