# Conventions

Rules for `packages/core`. Sections 1, 2, 3 and 6 are checked by a script (section 7). Sections 4 and 5 are guidance only.
Decision IDs are written as (D: Q23).

## 1. Package and imports

- One package holds everything (D: Q24).
- Components are built on Lit (D: P5).
- `package.json` has `"sideEffects": false`. Importing a file never registers an element.
- Apps register what they use:

```ts
import { GlassButton, define } from '@hig-web-components/core';
define(GlassButton);
```

- `define(...)` skips a tag that is already registered, so calling it twice is safe.
- No `@customElement(...)` decorator. It registers on import.
- No top-level calls in source files. Calls inside functions, methods and classes are fine. Lit `css` tagged templates in a `const` are fine.

## 2. Folder and file names

Each component has one folder in `src/components/`.

| File | Use |
| --- | --- |
| `<name>.ts` | Required. The component class. |
| `<name>.styles.ts` | Optional. Styles. |
| `<name>.stories.ts` | Optional. Storybook stories. |
| `<name>.test.ts` | Optional. Tests. |

- Nothing else is allowed. No loose files in `src/components/`. No sub-folders in a component folder.
- Folder name is kebab-case and does not start with `glass-` (`toggle-button`, not `glass-toggle-button`).
- Class name is `Glass<Pascal>` (`GlassToggleButton`). It is exported from `<name>.ts`.
- The class has `static tagName = 'glass-<name>'`.

## 3. Tag names

- Tag is `glass-<folder>` (D: Q23). Every tag in `src/` starts with `glass-`.
- A variant with different behaviour or structure gets its own tag (D: P14, P16).
- A variant that only looks different (style, size, colour, role) stays an attribute.
- Shared base classes are allowed. They live in `src/bases/<name>-base.ts`, are named `Glass<Pascal>Base`, are abstract, are never registered and have no `tagName`. This is not checked by the script.

## 4. Attributes and properties (guidance)

- Attribute names are lowercase kebab-case. Property names are camelCase.
- For a multi-word property set Lit `attribute: 'kebab-name'`.
- Boolean attributes default to false. Present means true.
- Strings, numbers, booleans and enums get attributes.
- Objects, arrays and functions are properties only (`attribute: false`).
- Reflect only state that styling or accessibility needs.
- Prefer `:state()` custom states for internal state.

## 5. Slots and parts (guidance)

- Names are lowercase kebab-case.
- The default slot is unnamed and holds the main content.
- Named slots are named by role: `icon`, `label`, `leading`, `trailing`, `footer` and so on.
- Parts are named by role. `base` is the outer element.
- The same name means the same thing in every component.
- Document them with `@slot` and `@csspart`.

## 6. Events (D: P6, P17)

- Native events first. Allowed native names: `input`, `change`, `toggle`, `beforetoggle`, `close`, `cancel`, `command`, `invalid`, `scroll`, `scrollend`, `focus`, `blur`, `click`.
- To re-dispatch a native event, use `new Event('change')`.
- A custom event is only added when no native event fits. Its name is `glass-<kebab>` and it uses `new CustomEvent`. It never reuses a native name.
- The name must be a string literal (or a template literal without expressions).
- Document each custom event in a JSDoc block in the same file:

```ts
/**
 * @fires glass-reorder - No native event reports a changed item order.
 */
```

- `@fires` is the Custom Elements Manifest syntax, so the CEM analyzer (set up in G22) picks the event and its reason up from the same tag. The reason says why no native event fits.
- Planned custom events (each re-checked when built): `glass-detent-change`, `glass-reorder`, `glass-sort`, `glass-swipe-action`, `glass-refresh`, `glass-push`, `glass-pop`.

## 7. The check

Run it locally and in CI (job `check`):

```sh
bun run lint:conventions   # checks packages/core
bun run test:unit          # tests the checker with fixtures
```

| Rule | Meaning |
| --- | --- |
| `layout/loose-file` | A file sits directly in `src/components/`. |
| `layout/folder-name` | Folder is not kebab-case, or starts with `glass-`. |
| `layout/nested-folder` | A component folder has a sub-folder. |
| `layout/missing-main` | Folder has no `<name>.ts`. |
| `layout/unexpected-file` | File is not one of the four allowed names. |
| `tag/prefix` | A tag in `customElements.define` or `static tagName` does not start with `glass-`. |
| `tag/missing` | `<name>.ts` has no exported `Glass<Pascal>` class with `static tagName`. |
| `tag/mismatch` | `tagName` is not `glass-<name>`. |
| `event/dynamic-name` | An event name is not a plain string literal. |
| `event/prefix` | A non-native event name is not `glass-<kebab>`, or a `CustomEvent` reuses a native name. |
| `event/undocumented` | A `glass-*` event has no `@fires <name> - <reason>` (or `@event`) in the same file. |
| `side-effects/package-json` | `sideEffects` is not `false` or an array of `*.css` globs. |
| `side-effects/top-level` | A top-level `customElements.define` or bare call. |
| `side-effects/decorator` | A `@customElement(` decorator. |
| `parse-error` | The checker could not parse a source file. |

Adding a native event to the allowlist needs a decision.
