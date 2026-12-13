# S08: Text input

## Goal

Build the text input base and the text field, secure field, number field and multi-line text view, all wrapping native inputs.

## Scope

| ID | Tag | HIG name | What it is |
|---|---|---|---|
| C1-11 | `glass-text-field` | Text fields | Single line text with clear button |
| C1-12 | `glass-secure-field` | Text fields (secure) | Password entry with reveal |
| C1-13 | `glass-number-field` | extra | Number entry with locale format |
| C1-14 | `glass-text-view` | Text views | Multi-line text |

- Creates the Text input base (B5), later reused by C2-04 and C2-14.
- Native: `<input>` (text, email, url, tel), `<input type=password>`, `<input type=number>`, `<textarea>`.
- All form-associated. Native events: `input`, `change`, `invalid`.
- Text type (email, url, tel) stays an attribute (D: P16).

## Out of scope

- Search field and combo box (tier 2).
- Digit entry (tier 2).
- Form row layout (S14).

## Depends on

- G25
- G26

Components used from earlier tasks: C0-03 `glass-tabler-icon` (G24a).

## Decisions that apply

- P6: native events first; custom only if none fits, glass- prefixed.
- P14: secure field and number field are separate tags.
- P16: native input `type` for text, email, url, tel stays an attribute.
- P18: number field is a kept extra.
- Q18: wrap and restyle the native input.
- Q19: all value controls work in a normal HTML form.

## Unconfirmed items it builds on

Stop and report `QUESTION:` instead of deciding these.

- Glass levels: test against the levels G8b ships; do not add or rename levels.
- Q7: `transparency` and `contrast` settings.

## Done when

- [ ] Every component passes the definition of done in [registry A4](../component-registry.md#a4-definition-of-done-g23).
- [ ] Native validation and `invalid` work in a form.
- [ ] Clear button and password reveal are keyboard accessible.
- [ ] Number field formats by locale and still submits a plain number.
- [ ] Autofill and IME input work.

## Suggested names

- Branch: `feat/s08-text-input`
- PR title: `S08: Text input`
- Thread title: `S08 Text input`

## Sources

- [Registry tier 1](../component-registry.md#tier-1-core-controls-14)
- [Registry B5, shared base classes](../component-registry.md#b5-shared-base-classes-d-p14)
- [Registry A4, definition of done](../component-registry.md#a4-definition-of-done-g23)
- [Decisions](../../decisions.md)
- [hig/05 components: controls](../../hig/05-components-controls.md)
