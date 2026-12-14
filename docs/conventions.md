# Conventions

Rules for `packages/core`. Sections 1, 2, 3 and 6 are checked by a script (section 7). Sections 4 and 5 are guidance only.
Decision IDs are written as (D: Q23).

## 1. Package and imports

- One package holds everything (D: Q24).
- Components are built on Lit (D: P5). `lit` is a normal `dependency` of the core package, kept external (not bundled, not a peer) (D: G2-b).
- Properties use standard decorators with `accessor` (`@property() accessor x`), not legacy `experimentalDecorators` and not `static properties` (D: G2-a). Vite 8 does not lower them, so a Babel step (`build/babel-decorators.ts`) converts them in the package build, the browser tests and Storybook.
- `package.json` has `"sideEffects": false`. Importing a file never registers an element.
- Importing a component registers nothing. The app calls `define(...)` (D: G1-b). Apps register what they use:

```ts
import { GlassButton, define } from '@hig-web-components/core';
define(GlassButton);
```

- `define(...)` skips a tag that is already registered, so calling it twice is safe.
- No `@customElement(...)` decorator. It registers on import. Renamed and namespace imports (`import * as d`, `@d.customElement`) are caught too.
- No other class decorator on a component class (the class in `components/<f>/<f>.ts`) unless it is in `ALLOWED_CLASS_DECORATORS` in `scripts/conventions/check.ts`. That list starts empty. Member decorators (`@property`, `@state`, `@query`) are fine.
- No code that runs when the module loads. That means any call or `new`, also in variable initialisers, `if`/`try`/loops, top-level `await` and `for await`, `export default` expressions, static fields, static blocks and computed keys. Also a top-level assignment to `globalThis.*`, `window.*`, `self.*` or `document.*` (any depth, any operator). Function and method bodies, instance fields and decorators are fine.
- Allowed at load time (the exceptions):
  - Tagged templates `css`, `html`, `svg` (their `${...}` parts are still checked).
  - Calls to `unsafeCSS`, `Symbol`, `Symbol.for`, `Object.freeze`.
  - Calls in a class `extends` clause, also nested: `class X extends FocusMixin(LitElement)`, `A(B(LitElement))` (mixins and shared bases: P14).
- `customElements.define` is never allowed at load time, in any form (`window.`/`globalThis.`/`self.`, `?.`, `['define']`, an alias like `const ce = customElements`, or `const { define: d } = customElements`).

## 2. Folder and file names

Each component has one folder in `src/components/` (D: G1-a).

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

- Native events first. The decided native names (P6): `input`, `change`, `toggle`, `beforetoggle`, `close`, `cancel`, `command`, `invalid`, `scroll`, `scrollend`, `focus`, `blur`, `click`. The checker also knows other standard DOM event names (pointer, mouse, keyboard, drag, touch, animation, transition and so on). The full list is `STANDARD_DOM_EVENTS` in `scripts/conventions/dom-events.ts`.
- To re-dispatch a native event, use `new Event('change')` or the matching constructor (`KeyboardEvent`, `PointerEvent`, ...). Any global whose name ends in `Event` counts as an event constructor, and so does a class that extends one (also `const E = class extends CustomEvent {}`, and relative imports under another name).
- `new X(...)` where `X` ends in `Event` but cannot be traced (imported from a package, or a local class that does not extend a known event) is `event/unresolved`: the checker cannot verify the name.
- A custom event is only added when no native event fits. Its name is `glass-<kebab>` and it uses `new CustomEvent`. A `CustomEvent` never reuses a standard name. Any other name must be `glass-<kebab>` too.
- The name must be a string literal (or a template literal without expressions). This also applies to `super(...)` in your own event subclasses (a class that extends `Event`, `CustomEvent` and so on). `new MyEvent()` counts as dispatching the name its `super` call uses.
- A custom event is documented in two places (D: G1-c), and the check keeps them in step:
  1. A `@fires` line in the JSDoc of the class that dispatches it (the class whose body contains the `new ...`), in the same file. A custom event built outside any class is a violation.
  2. An entry in the central list `packages/core/custom-events.json`.
- The two are keyed on the pair (event name, component tag), in both directions:
  - `@fires glass-x` on a component class with tag `T` needs the entry `{ name: "glass-x", tag: "T" }`, even if nothing dispatches it.
  - An entry `{ name: "glass-x", tag: "glass-b" }` is satisfied only by `@fires glass-x` on the class with tag `glass-b`. An event of `GlassA` listed under `glass-b` fails twice (`event-list/no-fires` and `event-list/not-listed`).
  - A dispatch in a class without a `tagName` (a base or helper class) needs `@fires` on that class, and the entry is matched by name only.

```ts
/**
 * @fires glass-reorder - No native event reports a changed item order.
 */
```

The list file looks like this (it starts empty). `tag` is the component that dispatches the event, so it must be `glass-<folder>` of an existing component, and that class must have the `@fires` line:

```json
{
  "$comment": "Central list of custom glass- events. See docs/conventions.md.",
  "events": [
    {
      "name": "glass-reorder",
      "tag": "glass-list",
      "reason": "No native event reports a changed item order."
    }
  ]
}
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
| `tag/prefix` | A tag in `customElements.define` (any alias form) or `static tagName` does not start with `glass-`. |
| `tag/missing` | `<name>.ts` has no exported `Glass<Pascal>` class with `static tagName`. |
| `tag/mismatch` | `tagName` is not `glass-<name>`. |
| `event/dynamic-name` | An event name (in `new ...Event(...)` or an event subclass `super(...)`) is not a plain string literal. |
| `event/prefix` | A non-standard event name is not `glass-<kebab>`, or a `CustomEvent` reuses a standard name. |
| `event/undocumented` | A `glass-*` event has no `@fires <name>` (or `@event`) in the JSDoc of the class that dispatches it, or is built outside a class. |
| `event/no-reason` | A `@fires glass-x` / `@event glass-x` line has no ` - <reason>`. |
| `event-list/missing` | `custom-events.json` is absent, not valid JSON, has the wrong shape, an entry lacks string `name` or `tag`, or a name + tag pair is listed twice. |
| `event/unresolved` | `new X(...)` where `X` ends in `Event` and cannot be traced to a known event class. |
| `event-list/not-listed` | A `glass-*` event that a component class documents with `@fires` or dispatches has no `{ name, tag }` entry for that component (name only for classes without a tag). |
| `event-list/no-reason` | A list entry has an empty or missing `reason`. |
| `event-list/unknown-tag` | A list entry's `tag` is not `glass-<folder>` of an existing component. |
| `event-list/no-fires` | A list entry's component class has no `@fires` / `@event` line for the event. |
| `side-effects/package-json` | `sideEffects` is not `false` or an array of `*.css` globs. |
| `side-effects/top-level` | Code that runs at load: a call, `new`, `await` or `for await` at module top level, in a static field, static block or computed key, or an assignment to `globalThis`/`window`/`self`/`document` (see section 1 for the exceptions). |
| `side-effects/decorator` | A `@customElement` decorator (also renamed or namespace imports), or any class decorator on a component class that is not in `ALLOWED_CLASS_DECORATORS`. |
| `no-hard-coded-values/length` | A length with a unit (any CSS length unit, case-insensitive: `px`, `rem`, `em`, `pt`, `pc`, `q`, `cm`, `mm`, `in`, `ch`, `ex`, `cap`, `ic`, `lh`, `rlh`, `rex`, `rch`, `ric`, `rcap`, `vh`, `vw`, `vi`, `vb`, `vmin`, `vmax`, the `d`/`s`/`l` viewport forms such as `dvh`, and the container units `cqw`, `cqh`, `cqi`, `cqb`, `cqmin`, `cqmax`; also `0px`) in a scanned source. A unit glued to an interpolation (`${n}px`, `${12}rem`) counts too. Plain `0`, `%` and unitless numbers are fine. |
| `no-hard-coded-values/colour` | A hex colour (in a declaration value or a colour attribute such as `fill="#fff"`, not in a selector like `#face {` or `url(#id)`), `#${...}`, or an `rgb(`, `rgba(`, `hsl(`, `hsla(`, `hwb(`, `oklch(`, `oklab(`, `lab(`, `lch(`, `color(` literal there. |
| `no-hard-coded-values/declaration` | `font-size`, `line-height`, `font-weight`, `letter-spacing`, `border-radius` (and its corner forms), `font-family` or `font` whose value has no `var(--*)` (or interpolation, a unitless `line-height`, `0`, percentages such as `50%`, `inherit`, `initial`, `unset`, `revert`). |
| `no-hard-coded-values/allow-no-reason` | A `glass-allow-value:` comment with no reason. |
| `parse-error` | The checker could not parse a source file. |

Adding a name to the P6 native list needs a decision. Other standard DOM names are added in `dom-events.ts` with a link to their spec or MDN page.

## 8. Tokens: no hard-coded values

Component styles under `src/components/` (not stories or tests) use tokens only. Scanned: `css` and `unsafeCSS(...)` text (also `unsafeCSS(CONST)` when `CONST` is a `const` string or template literal in the same file), `<style>` blocks inside `html`/`svg` templates, `html` and `svg` attribute values (`style=`, `fill=`, `stroke-width=`, ...; geometry attributes `d`, `points`, `viewBox` and `transform` are skipped), `styleMap({...})` objects (numbers for length properties count as px) and literal values assigned through `el.style.x = '...'`, `style.setProperty(name, '...')` and `style.cssText = '...'`. The lit helpers are found under any import name (`import { css as style }`) or namespace (`lit.css`).

- Colour `--glass-color-*`, type `--glass-font-*`, spacing `--glass-space-*`, radii `--glass-radius-*`, sizes `--glass-size-*`, widths `--glass-width-*`.
- Widths: write borders, outlines and separators with `--glass-width-*` (`separator`, `field-ring`, `stroke`, `stroke-tooltip`, `focus-ring`, `focus-ring-inner`), for example `border: var(--glass-width-separator) solid var(--glass-color-separator)` and `outline: var(--glass-width-focus-ring) solid ...`. `1px`, `2px` and the like still fail. The macOS focus ring is 3.5 plus a 1 inner line (G4b-e).
- `GlassElement` sets the custom states `:state(platform-ios)`, `:state(platform-macos)` and `:state(control-size-small|medium|large)`. Tokens already change with them; style on a state only for structure.
- Concentric radii: use the `concentric(outer, padding)` helper, not a hand-made number.
- Density by pointer (fine or coarse) comes from `--glass-size-hit-target` (and `-min`), not from the platform.
- Text tokens follow G3: `textSizing` picks rem (scalable) or Apple px (fixed); `textScale` multiplies both (decision G4b-a).
- Escape hatch: a comment `/* glass-allow-value: <reason> */` (or `// glass-allow-value: <reason>`) on the same line or the line above. The reason is required.
- Not checked: named colours (`red`), `src/tokens/**`. The rule runs in `bun run lint:conventions` (CI job `check`).
