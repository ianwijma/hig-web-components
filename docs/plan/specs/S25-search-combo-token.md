# S25 spec: Search and text 1: search field, combo box, token field

Task: [S25](../tasks/S25-search-combo-token.md). Definition of done: [registry A4](../component-registry.md#a4-definition-of-done-g23) and `docs/definition-of-done.md` (all 15 items, "n/a + reason" where one does not apply).

## 1. Goal

Ship `glass-search-field` (C2-04), `glass-combo-box` (C2-14) and `glass-token-field` (C2-15). All form-associated, native events only (`input`, `change`, `invalid`), no new custom events.

## 2. Shared rules

- Copy the S08 pattern (commit 841ee591): `packages/core/src/components/<name>/<name>.ts`, `.styles.ts` if needed, `.stories.ts` (`Default`, `States`, `Sizes`), tests in `tests/components/<name>.test.ts` plus fixture, export from `packages/core/src/index.ts`, JSDoc for the manifest (conventions section 11).
- Tokens only (conventions section 8). New sizes/colours go in `tokens/metrics.ts` / `tokens/colors.ts`, then regenerate (`bun run tokens`); never hand-edit `*.generated.ts`.
- Text input base: `packages/core/src/bases/text-input-base.ts` (`GlassTextInputBase`). Search field and combo box extend it. Token field does not (registry B5 lists only C2-04, C2-14); it uses `FormAssociatedMixin` directly.
- Popup list: `PopoverController` (`overlay/popover.ts`, conventions section 24) and a `glass-surface` at the default level; do not add or rename glass levels.
- Icons: Tabler (`tablerSearch`, `tablerCircleXFilled` or whatever the S08 clear button uses; reuse it).
- RTL works (logical properties); Reduce Motion respected; light/dark.
- Files are changed only with Read/Edit/Write tools. No sed/awk/python/node/heredoc/redirect into source files.
- Commands with long output go to `/workspace/build-cache/ian/claude-tmp/claude-1000/-home-ian--t3-worktrees-hig-web-components-t3-94ea0c88-e95e36cd1c56a943/f73a09dc-556a-4dc3-9aa5-cbd7afe0e3f4/scratchpad/<name>.log`; grep it, never print whole. Workers run only their own test files.

### Standing rules (coordinator)

- Never `pkill`/`killall`; stop only processes you started, by PID. The machine is loaded: if a local browser run times out, note it and move on (CI is the proof), do not retry forever.
- Do not delete `node_modules` or build output. Do not commit stray build output. No push, no PR.
- Do not edit `docs/decisions.md` or `docs/open-questions.md`.
- Commit messages end with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.
- Self-check before committing: forced-colours states that look identical; 44pt hit areas (iOS) centred; attributes removed or set to null must not crash or warn; no fixed block-size (use `min-block-size` so text scaling works); a value/property set after connect but before first render is kept; `setCustomValidity` updates the invalid look; clicks on nested controls (clear button, chevron, chip remove) do not also activate the parent; listeners and observers removed on disconnect, including mid-animation; no axe exception wider than a decision allows.

## 3. Shared groundwork: suggestion list (S25-b, S25-c, S25-d)

New `packages/core/src/interaction/suggestion-list.ts`, `SuggestionListController` (Lit reactive controller), used by combo box and token field:

- Source: the host's light-DOM child `<option>` elements (S25-b). Label = `label` attr or text; value = `value` attr or label; `disabled` skipped. Watch changes with a `MutationObserver`.
- Filter (S25-c): `filter="prefix"` (default) keeps options whose label starts with the typed text, case-insensitive (`Intl.Collator`/`toLocaleLowerCase`); `filter="none"` shows the full list (macOS NSComboBox style). The host passes the mode and the current text.
- Renders, in the host shadow root, a popover (`PopoverController`, manual mode, anchored to the field) holding a `glass-surface` with `role="listbox"` and one `role="option"` element per visible option, each with a stable `id`.
- Focus stays on the input (APG combobox). Active option is tracked by the controller and exposed with `aria-activedescendant` on the input (`a11y/aria.ts` `setAriaActiveDescendant`). This is the activedescendant mode the roving engine lacks (conventions section 19 line "left to a later task"); add it here and update that conventions line.
- Input attributes: `role="combobox"`, `aria-autocomplete="list"` (or `none` with `filter="none"`), `aria-expanded`, `aria-controls`.
- Keys (APG editable combobox, list autocomplete): Down opens and moves to next (opens on first option); Up opens and moves to last/previous; Alt+Down opens without moving; Alt+Up closes; Enter accepts the active option (closes); Esc closes when open, otherwise clears the text; Home/End stay in the text; typing opens the list (when it has matches) and resets the active option; Tab closes without accepting. Pointer: click an option accepts it; clicking outside closes. Active option scrolls into view.
- `accept(option)` callback supplied by the host.

## 4. `glass-search-field` (C2-04)

- Extends `GlassTextInputBase`, renders `<input type="search" enterkeyhint="search">`, `defaultAutocomplete` off, leading magnifying-glass icon, capsule shape per Figma (`docs/hig/10-figma-metrics.md` 2.6: macOS 24 high r capsule; iOS 44 from the shared `field-height` token, as the iOS 27 kit sidebar search field). Sizes from tokens.
- Clear (S25-e): a clear button (x) shows when the value is not empty; pointer click clears and returns focus to the input; Esc clears (make it consistent in Chromium, Firefox, WebKit; hide the native `::-webkit-search-cancel-button`). Clearing fires native `input` then `change` like the text field clear button (S08-a). No "Cancel" text button (S38).
- Search tokens (S25-f): app adds `<glass-chip slot="token" removable>` light-DOM children; they render before the text. User removal: chip's own remove (it fires `glass-remove`, which bubbles to the app); the field then always removes that chip from the DOM (the chip event is not cancelable, S07-e; the app learns which token went from the bubbling `glass-remove`). Backspace with caret at start and no selection moves focus to the last token; Backspace/Delete on a focused token removes it, focus goes to the previous token or back to the input. Left/Right arrows move between tokens and input (mirrored in RTL). Tokens are `tabindex=-1` inside the field (one Tab stop for the field). Removing a token fires native `input` on the host. Form value is the text only.
- Root wraps in a `<search>` landmark? No: the field is a control; the landmark is the app's or the search bar's (S38). `role="searchbox"` comes from the native input.

## 5. `glass-combo-box` (C2-14)

- Extends `GlassTextInputBase`, renders `<input type="text">` plus a trailing chevron (disclosure) button (`tabindex=-1`, `aria-hidden` not needed if it has a label; pointer toggles the list). Uses `SuggestionListController`.
- `filter` attribute: `prefix` (default) | `none` (S25-c).
- Accepting an option sets the input text to the option label and fires native `input` then `change`. Free text is allowed (editable combobox). Form value = the text.
- Child `<option>` elements are not rendered in light DOM (default slot not rendered / `display:none`).

## 6. `glass-token-field` (C2-15)

- Custom (no native token input): `FormAssociatedMixin` element with an inner `<input>` (`role="combobox"` via `SuggestionListController`, S25-d) and the tokens before it, wrapping like NSTokenField. Records "why not native" in the JSDoc (Q18).
- Tokens are `glass-chip removable` elements rendered in the shadow root from the `tokens: string[]` property. The `value` attribute holds the default tokens, comma separated; form reset restores them; restore uses `formState`.
- Form value (S25-a): one FormData entry per token under `name`, like `<select multiple>` (`setFormValue(FormData)`); text still in the input is not submitted. `required` is invalid with zero tokens.
- Tokenize: Enter or comma turns the trimmed input text into a token (NSTokenField default); empty text does nothing; Enter on an active suggestion accepts it as a token; blur tokenizes left-over text (NSTokenField does). Pasting text with commas makes several tokens.
- Remove by keyboard: Backspace at caret start (no selection) moves focus to the last token; Backspace/Delete on a focused token removes it and focuses the previous token or the input; Left/Right move between tokens and input (RTL mirrored); tokens `tabindex=-1`, one Tab stop. Pointer: chip remove button. Chip `glass-remove` is handled internally and stopped from leaving the shadow root.
- Every user add/remove fires native `input` then `change` on the host.
- `role="group"` with the label on the host (via `internals`).

## 7. Decisions

| ID | Decision | Written into |
|---|---|---|
| S25-a | Token field: one form entry per token under `name` | this spec 6, conventions (new section 32), token-field.ts JSDoc |
| S25-b | Combo choices are child `<option>` elements; no `options` property | this spec 3, conventions 32, combo-box.ts JSDoc |
| S25-c | List filters by typed prefix by default; `filter="none"` shows the full list | this spec 3/5, conventions 32, combo-box.ts JSDoc |
| S25-d | Token field suggestions reuse the combo list (`<option>` children) | this spec 3/6, conventions 32 |
| S25-e | Search field: clear button and Esc clear; no Cancel text button | this spec 4, conventions 32, search-field.ts JSDoc |
| S25-f | Search tokens added by app, removed by user, form value is the text only | this spec 4, conventions 32, search-field.ts JSDoc |

Further P19-style choices made in this spec (for the decisions file): prefix match, case-insensitive; Esc closes list then clears text (APG); combo chevron button is not a Tab stop; tokens inside search/token field are not Tab stops (one Tab stop per field, arrows reach tokens); token field `value` attribute = comma-separated default tokens; Enter, comma and blur tokenize; search field always removes a token chip on its `glass-remove`; Up/Down clamp at the list ends (NSComboBox); duplicate tokens allowed (NSTokenField); token field's inner input `input`/`change` from typing are not passed on (typing is no value change), the host fires `input`+`change` only when tokens change; search field iOS height 44 (`field-height`); active option uses the `fill` colour (accent fails contrast); the suggestion popup is an internal element without manifest entry.

## 8. Verify

- Per component: its own browser test file only (`bun test tests/components/<name>.test.ts`), output to scratchpad.
- Tests cover: search field clear by button and by Esc (`input` + `change` fired), token removal by Backspace and pointer; combo box APG keys (Down/Up/Alt+Down/Enter/Esc/Tab), `aria-expanded`/`aria-activedescendant`, filtering on and off, form submit/reset/restore; token field add by Enter, comma, suggestion and blur, remove by Backspace/Delete/pointer, FormData has one entry per token, reset, `required`; RTL arrows; axe clean.
- Final, one coder: unit, typecheck, `lint:conventions`, build (CEM + wrappers regenerate), browser tests, a11y, visual (`bun run test:visual:update` then `test:visual:docker`), all outputs to scratchpad logs.

## 9. Work plan (one commit each)

1. Groundwork only (own commit, subject starts `S25: groundwork`): `SuggestionListController` with its own test (`tests/interaction/suggestion-list.test.ts`, added to the browser test list in `package.json` if lists are explicit), new tokens + regenerated size/spacing token story baselines if rows were added, conventions section 19 line update. Built on the G15a popover layer on develop (S09 is not merged; do not use anything from it).
2. `glass-search-field`, stories, tests.
3. `glass-combo-box`, stories, tests.
4. `glass-token-field`, stories, tests.
5. Final: conventions section 32 (search, combo, token), registry/plan touch-ups, manifest, wrappers, a11y lists, tracker S25 `"status":"done"`, visual baselines, full run.
