# G26 spec: Vue wrappers

Task: [G26](../tasks/G26-vue-wrappers.md). Decisions: P5, P6, P17, Q19, Q23, Q24, G1-b, G2-b, conventions.md section 4.
Status: built. Decided (docs/decisions.md G26-a to G26-d): the wrapper registers its element on first use, in the
browser only, through core's `define()` (G26-a); plain `v-model` (G26-b); component `GlassSwitch`, element class
re-exported as `GlassSwitchElement` (G26-c); a refused v-model change flips back to the app's value (G26-d).
Generated output is gitignored. Sections 1-17 below are the phase 1 draft; this block and the next override them.

### Registration (G26-a, overrides sections 8, 11 and 17)

- `setup()` calls core `define(ElementClass)` when `customElements` exists, before the render creates the element.
  The server registers nothing. Importing a wrapper registers nothing (G1-b) and stays side-effect free (Q24): an app
  that uses only `GlassSwitch` bundles only the switch class.
- `define()` skips a tag that is already registered, so an app that called `define()` itself keeps working.
- Nested elements (switch uses `glass-surface`; button uses `glass-surface` and `glass-spinner`): core's `define()`
  registers an element's `static dependencies` first (G26-e), so the wrapper needs no extra code and an app needs no
  hand registration. The `typeof document` check is the browser test (Lit leaves a fake `customElements` on the server).
- SSR now imports core at runtime, so core must import without a DOM. Tested in a separate process with no DOM
  globals, from the built packages and from source, plus `renderToString` output and hydration.

### Phase 2 changes (override the sections below where they differ)

- G25 model is on the branch: `scripts/wrappers/model.ts` (contract lines 84-92) and `scripts/wrappers/build.ts`
  (`bun run wrappers [--only vue] [--check] [--manifest path]`). Do not edit either; report needed changes.
- `scripts/wrappers/vue.ts` exports `generator: WrapperGenerator` with `name: 'vue'`; `generate(model)` returns files
  under `packages/vue/` only and writes nothing. No `wrappers:vue` script.
- Generated output is one gitignored file, `packages/vue/src/components.ts` (already in `.gitignore`). No committed
  output, no committed-output drift check. Build, typecheck and tests generate first.
- `packages/vue/src/index.ts` re-exports `./components` and each element class as `Glass<Name>Element`
  (`export type`-only is not enough for `instanceof`; use `export { GlassSwitch as GlassSwitchElement } from '@hig-design/core'`
  only if SSR import stays safe, else `export type`; see C1).
- Shared files (root package.json, CI, .gitignore, bun.lock, docs) are touched minimally so a G25 merge does not conflict.

## 1. Goal

`bun run wrappers --only vue` turns the Custom Elements Manifest into Vue 3 components in `packages/vue`, one per manifest element
(`glass-surface`, `glass-tabler-icon`, `glass-svg-icon`, `glass-spinner`, `glass-button`, `glass-switch`, `glass-backdrop`,
`glass-config`, and every future one). No per-component hand code. Typed props, native and custom events, typed slots,
`v-model` on form controls through native `input`/`change`. Builds, type-checks, side-effect-free import, browser smoke tests.

## 2. Dependency on G25 (shared model)

G25 owns `scripts/wrappers/model.ts`, the framework-neutral CEM reader. As of 2026-12-17 `origin/feat/g25-react-wrappers`
does not exist. G26 does not write its own reader. Steps C1 and C3-prep can start now; C2 waits for model.ts.

What Vue needs from `model.ts` (send this list to the G25 thread):

| Need | Why |
|---|---|
| `readModel(manifestPath?)`: runs the analyzer in memory when the file is missing (like `scripts/check-manifest.ts`) | generator works without a full core build |
| Per element: `tagName`, `className`, `description`, `formAssociated: boolean` | component name, docs, model detection |
| Inherited members flattened (base classes, mixins) | switch gets `platform`, `control-size` from bases |
| Public settable fields: `name`, `attribute?`, `typeText`, `typeReferences` (import source + name), `description`, `deprecated?`; no `_`/`#`, static, readonly, methods, `@state` | props, imports for types |
| Attribute-only entries (`@attr` with no field, e.g. `motion`, `renderer`, `motion-press`) | settings props |
| Events: `name`, `typeText`, `glassKind: 'native' | 'custom'` | event typing |
| Slots: `name` (`''` = default), `description` | slot typing |
| Stable order (manifest order) | deterministic output, drift check |

## 3. File layout

| Path | Kind |
|---|---|
| `scripts/wrappers/vue.ts` | generator (G26). G25 owns `model.ts` and its own `react.ts` |
| `packages/vue/src/runtime.ts` | hand-written, generic: `defineWrapper`, attribute serialiser, slot helper, model binding |
| `packages/vue/src/generated/<name>.ts` | one generated file per element (`switch.ts`, `button.ts`, ...) |
| `packages/vue/src/generated/index.ts` | generated barrel |
| `packages/vue/src/index.ts` | `export * from './generated/index';` |
| `tests/vue/` | all Vue tests and fixtures (own folder, no clash with G25) |

Generated files start with `// Generated by scripts/wrappers/vue.ts from the custom elements manifest. Do not edit.`
Built: one gitignored file `packages/vue/src/components.ts` instead of `generated/`, see the phase 2 block.

## 4. Prop, attribute and property rules (verified against Vue 3.5.47)

Vue `runtime-dom/src/patchProp.ts`: plain key on an element is set as a property when `key in el`, else as an attribute.
`^key` forces an attribute, `.key` forces a property. Not-upgraded elements fail `key in el`, and plain `patchAttr` writes
`false` as the string `"false"` (still "on" for a boolean attribute). Settings like `motion` must stay attributes
(conventions.md section 4). So the wrapper never passes a plain key:

| Manifest entry | Wrapper prop | Rendered as |
|---|---|---|
| field with attribute, type only string/number/boolean/literals (and null/undefined) | camelCase field name | `^<attribute>`; `true` -> `''`, `false`/`undefined`/`null` -> removed, number -> `String(n)` |
| field with attribute, any other type (an alias, object, array, function) | camelCase field name | `mixed`, decided per value: object, array or function -> `.<field>`; anything else -> `^<attribute>` as above |
| attribute-only (`@attr`, settings) | camelCase of attribute | `^<attribute>` (same serialiser) |
| field without attribute | field name | `.<field>` (property), only when not `undefined` |
| model field (section 6) | `modelValue` | `.<field>` |

Type aliases are not resolved by the generator (the manifest has the name only), so an alias is `mixed` and the runtime
looks at the value. When a `mixed` prop switches kind (text -> object, object -> text) or becomes `undefined`/`null`,
Vue removes the old key first (an attribute is removed, a property is set to `null`), then writes the new one, so
nothing is left over. On the server an object is left out (no attribute, no `[object Object]`, no literal `.name`
attribute); on hydration the property is set. Tests B3 (props), S1 and B13.

Example: `glass-switch` field `defaultChecked` has attribute `checked` -> prop `defaultChecked` renders `^checked`.
The live state field `checked` (no attribute) is the model.

Runtime prop declarations: boolean props `{ type: Boolean, default: undefined }` (so `<GlassSwitch disabled />` is `true`
and an absent prop stays `undefined`, not `false`); all others `{ default: undefined }`. Unset props render nothing.

Property set before `define()`: Vue writes an own property; Lit picks it up on upgrade. Test B3 proves it.

## 5. Events

- Native and custom events are **not** listed in the runtime `emits`. Listeners fall through to the root element
  (`componentRenderUtils.ts` fallthrough), so they are real DOM listeners: `.prevent`, `.stop`, `.capture`, `.once`
  behave as on a native element, and the handler gets the real `Event`.
- Custom `glass-` events: `@glass-detent-change` compiles to `onGlassDetentChange`, which runtime-dom hyphenates to
  `glass-detent-change`. Nothing extra needed.
- Only `update:modelValue` is a real Vue emit.
- Typing is type-only: the exported component type carries `on<Event>` handler props from the manifest event types
  (`input: (e: Event) => void`, custom: `CustomEvent<...>` from `typeText`). Events not in the manifest (for example
  `click`) still work through fallthrough, typed by Vue's default.
- `class`, `style` and unknown attributes fall through to the element.

## 6. v-model

Model detection (generic): element is `formAssociated` and has a public boolean field `checked` -> model field `checked`;
else form-associated with field `value` and fires `input` -> model field `value`. Pilot: only `glass-switch`.
Binding name: `Q-V2` (recommended plain `v-model`, prop `modelValue`, emit `update:modelValue`).

Behaviour (in `runtime.ts`, generic):

| Case | What happens |
|---|---|
| render, `modelValue !== undefined` | `.checked = modelValue` |
| element fires `input` or `change` | read `el.checked`; if it differs from `modelValue`, emit `update:modelValue` once (input and change for the same toggle emit once) |
| app refuses or changes the value in the handler | after `nextTick`, if `modelValue !== undefined` and `el.checked !== modelValue`, set `el.checked = modelValue` (no event, like native) |
| app changes the value from outside | normal prop patch sets `.checked`; no `input`/`change` (native behaviour) |
| form reset | document `reset` listener (capture, added on mount, removed on unmount) with `event.target === el.form`; after `setTimeout(0)` (not a microtask: a user-clicked reset runs the listener before the reset itself) read `el.checked`, emit if it differs. Covers `form.reset()`, native reset button, `glass-button type="reset"` |
| no `v-model` (`modelValue` undefined) | element is uncontrolled; nothing is set or reverted |

Initial state for form reset is the `defaultChecked` prop (attribute `checked`), as in plain HTML.

Comparisons are generic, not `===` (tested with a fake form control in `tests/vue/fixtures/fake.ts`):

- The element value is compared with the model as the app would receive it: after `v-model.trim` (strings) and
  `.number` (`parseFloat`, as Vue's `emit` does). Equal means no update, no write-back and no rewrite on the next
  render (typing "a " into a trimmed model that holds "a" leaves the text alone). Arrays are compared by items, so
  `input` + `change` of one edit emit once. A real refusal (not equal) still flips back.
- `modelModifiers` is a declared prop, so `v-model.lazy/.trim/.number` do not reach the element as
  `modelmodifiers="[object Object]"`. `.lazy`: the update comes with `change` only.
- A form value with no `input` and no `change` event is not a model: its live field stays a plain prop.

## 7. Slots

- Manifest slots -> `slots: Object as SlotsType<{ default?: () => VNode[]; icon?: () => VNode[] }>` (SlotsType: Vue >= 3.3).
- Default slot children are passed as children.
- Named slot `x`: element and component vnodes are cloned with `cloneVNode(vnode, { slot: 'x' })`; text and comment
  nodes are wrapped in `<span slot="x" style="display: contents">`. Fragments are flattened first.

## 8. Registration and element access

- `Q-V1` decides who calls `define()`. Recommended: the app, as in core (G1-b). Then the wrapper has only
  `import type` from `@hig-design/core`: no runtime import, which makes SSR import safe by construction.
- Component instance exposes `el` (the element) via `expose`. Assumption, follows Vue libraries.

## 9. Example generated output

`packages/vue/src/generated/switch.ts` (shape; exact field list comes from the manifest):

```ts
// Generated by scripts/wrappers/vue.ts from the custom elements manifest. Do not edit.
import type { SlotsType } from 'vue';
import { defineWrapper, type WrapperComponent } from '../runtime';

export interface GlassSwitchProps {
  /** Form field name. */
  name?: string;
  disabled?: boolean;
  value?: string;
  /** Initial state; form reset returns to it. Attribute `checked`. */
  defaultChecked?: boolean;
  required?: boolean;
  motion?: string;
  motionState?: string;
  motionDrag?: string;
  motionPress?: string;
  gestures?: string;
  renderer?: string;
  platform?: 'ios' | 'macos';
  controlSize?: 'small' | 'medium' | 'large';
  /** Live state (element property `checked`). Bound by `v-model`. */
  modelValue?: boolean;
}

export interface GlassSwitchEvents {
  input: (event: Event) => void;
  change: (event: Event) => void;
  'update:modelValue': (value: boolean) => void;
}

export const GlassSwitch: WrapperComponent<GlassSwitchProps, GlassSwitchEvents, SlotsType<{}>> =
  /* @__PURE__ */ defineWrapper({
    name: 'GlassSwitch',
    tag: 'glass-switch',
    props: {
      name: {}, disabled: { boolean: true }, value: {}, defaultChecked: { boolean: true }, required: { boolean: true },
      motion: {}, motionState: {}, motionDrag: {}, motionPress: {}, gestures: {}, renderer: {}, platform: {}, controlSize: {},
    },
    attributes: {
      name: 'name', disabled: 'disabled', value: 'value', defaultChecked: 'checked', required: 'required',
      motion: 'motion', motionState: 'motion-state', motionDrag: 'motion-drag', motionPress: 'motion-press',
      gestures: 'gestures', renderer: 'renderer', platform: 'platform', controlSize: 'control-size',
    },
    properties: [],
    model: { field: 'checked' },
    slots: [],
  });
```

`packages/vue/src/generated/button.ts`:

```ts
// Generated by scripts/wrappers/vue.ts from the custom elements manifest. Do not edit.
import type { SlotsType, VNode } from 'vue';
import { defineWrapper, type WrapperComponent } from '../runtime';

export interface GlassButtonProps {
  type?: 'submit' | 'reset' | 'button';
  name?: string;
  value?: string;
  loading?: boolean;
  variant?: 'bordered' | 'borderless' | 'filled' | 'tinted'; // literal union from the manifest
  buttonRole?: 'normal' | 'destructive' | 'cancel';
  disabled?: boolean;
  motion?: string;
  renderer?: string;
  platform?: 'ios' | 'macos';
  controlSize?: 'small' | 'medium' | 'large';
}

export interface GlassButtonEvents {} // the button fires only inherited native events (click, submit via the form)

export const GlassButton: WrapperComponent<
  GlassButtonProps,
  GlassButtonEvents,
  SlotsType<{ default?: () => VNode[] }>
> = /* @__PURE__ */ defineWrapper({
  name: 'GlassButton',
  tag: 'glass-button',
  props: { type: {}, name: {}, value: {}, loading: { boolean: true }, variant: {}, buttonRole: {}, disabled: { boolean: true },
    motion: {}, renderer: {}, platform: {}, controlSize: {} },
  attributes: { type: 'type', name: 'name', value: 'value', loading: 'loading', variant: 'variant',
    buttonRole: 'button-role', disabled: 'disabled', motion: 'motion', renderer: 'renderer', platform: 'platform',
    controlSize: 'control-size' },
  properties: [],
  slots: [''],
});
```

`defineWrapper` is annotated `/*#__NO_SIDE_EFFECTS__*/` and only calls `defineComponent`.

Usage:

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { GlassSwitch, GlassButton } from '@hig-design/vue';
const on = ref(false);
</script>
<template>
  <form @submit.prevent="save">
    <GlassSwitch v-model="on" name="wifi" motion="none" @change="log" />
    <GlassButton name="action" value="save">Save</GlassButton>
  </form>
</template>
```

## 10. Button submit (no wrapper code needed)

`glass-button` submits through a private inner form and calls `requestSubmit()` on the host form, so the real `click`
bubbles first. `@click.prevent` on an ancestor or on the wrapper cancels the submit; `@submit` on the form receives the
submit with the button's `name`/`value` (G24b-h). The wrapper must not stop or re-dispatch `click`. Tests B9.

## 11. SSR

- Importing `@hig-design/vue` with no DOM must not throw: `runtime.ts` and generated files touch no `window`,
  `document`, `customElements` or `HTMLElement` at load and import nothing at runtime from core (with `Q-V1` option 1).
- `renderToString` outputs the tag, its attribute props and light-DOM slot children, e.g.
  `<glass-switch name="wifi" motion="none"></glass-switch>` and
  `<glass-button name="action" value="save">Save</glass-button>`. No shadow DOM (no Lit SSR); the element draws after
  the client loads core and `define()` runs.
- Property-only values (`modelValue`, tabler `icon`) are not rendered on the server; the client sets them on hydration.
- Server keys must be plain attribute names (strip `^`; drop `.` keys) if Vue's SSR does not; client hydration must not
  log a mismatch warning (test S2/B13).

## 12. Build, exports, package

- `packages/vue/package.json`: `"sideEffects": false`, `exports: { ".": { types, import } }` -> `dist`, dependency
  `"@hig-design/core": "workspace:*"` (normal dependency, as Lit in G2-b), peer `vue >=3.5.27` (checked with real installs: `^attr` works in the 3.4 runtime, but the 3.4 to 3.5.26 server renderer writes a literal `^name` attribute), dev `vue-tsc`,
  `@vitejs/plugin-vue`.
- Build: `tsc -p tsconfig.json` (render functions, no SFC in the package). Vue is external (import only).
- Root scripts: `"wrappers:vue": "bun scripts/wrappers/vue.ts"`, `"wrappers:vue:check": "bun scripts/wrappers/vue.ts --check"`
  (regenerates in memory, fails with a file list if anything differs from disk).
- TypeScript: the repo uses TypeScript 7. vue-tsc needs the TS JS API. Step C0 checks it; fallback is a package-local
  `typescript@~5.9` dev dependency in `packages/vue` used by vue-tsc only. If neither works: report BLOCKED.

## 13. CI

- `check` job, after `manifest:check`: `bun run wrappers:vue:check`, then `typecheck` (includes vue-tsc on
  `tests/vue/**/*.vue` and `packages/vue`).
- `test:unit` gains `tests/vue/generator.test.ts`, `tests/vue/ssr.test.ts`, `tests/vue/tree-shake.test.ts`.
- `test:browser` gains `tests/vue`; `test:browser:engines` gains `tests/vue/model.test.ts` (event order differs per
  engine). Add the new files to `tests/browser-timings.json`.
- Locally run only single files: `PATH=/workspace/build-cache/ian/claude-tmp/bun-1.4.5/bun-linux-x64:$PATH bun test tests/vue/model.test.ts`.

## 14. Tests (each must fail without its feature)

Browser fixtures are `.vue` files bundled with Vite + `@vitejs/plugin-vue` (same pattern as `tests/components/*-fixture.ts`, IIFE).

| # | File | Checks | Fails without |
|---|---|---|---|
| U1 | generator.test.ts | fixture manifest -> props, attribute map (kebab, `defaultChecked`->`checked`, `@attr`-only), property list (object type), model only on form-associated `checked`, slots, custom event type | each mapping rule |
| U2 | generator.test.ts | output is deterministic (two runs equal) and `--check` fails on a changed file | `--check` |
| S1 | ssr.test.ts | import in bun with no DOM does not throw; `renderToString` exact strings (switch, button with slot, icon without property) | SSR-safe runtime |
| T1 | tree-shake.test.ts | bundle importing only `GlassSwitch` has no `glass-button`; bundle of a bare `import '@hig-design/vue'` has no top-level call | `sideEffects`, pure annotation |
| B1 | props.test.ts | mount before `define()`: `motion="none"` attribute, no own `motion` property after upgrade | `^` attributes |
| B2 | props.test.ts | `disabled` true->false removes the attribute | serialiser |
| B3 | props.test.ts | tabler `icon` object set as property, also when mounted before `define()` | `.` properties |
| B4 | model.test.ts | click -> model true; only `input` dispatched -> updates; only `change` -> updates; input+change -> one emit | model listeners, dedupe |
| B5 | model.test.ts | app sets model false -> `el.checked` false, no `input`/`change` fired | prop patch |
| B6 | model.test.ts | handler refuses -> after click + tick `el.checked` equals the model | revert |
| B7 | model.test.ts | form reset by `form.reset()`, clicked native reset button, `GlassButton type="reset"` -> model equals `defaultChecked` | reset listener, `setTimeout` |
| B8 | model.test.ts | v-model state appears in `FormData` on submit | model sets property |
| B9 | button.test.ts | `@submit.prevent` gets one submit with `name`/`value`; `@click.prevent` on ancestor -> no submit; on wrapper -> no submit | fallthrough listeners |
| B10 | events.test.ts | `@click` gets `MouseEvent`; `@glass-test` gets a dispatched `CustomEvent` | fallthrough |
| B11 | slots.test.ts | default slot text; named slot element has `slot="icon"` and `assignedSlot.name === 'icon'`; text in a named slot is wrapped | slot helper |
| B12 | props.test.ts | `class`/`style` reach the element; `expose().el` is the element | fallthrough, expose |
| B13 | ssr-hydrate.test.ts | SSR string hydrated in browser: no mismatch warning, model and icon applied | SSR key handling |
| TY1 | types.vue (vue-tsc) | `@ts-expect-error` on wrong prop type, wrong `v-model` type, unknown slot; `@change` param is `Event` | typed wrapper |

## 15. Assumptions (obvious convention, not asked)

- Import path is the package root `@hig-design/vue` only; tree shaking per Q24, no subpaths.
- Component name pattern `Glass<Name>` (from `className`) unless `Q-V4` changes it.
- Unknown native events are untyped but work (fallthrough).
- No Storybook stories for Vue wrappers (DoD items are per component; wrappers are generated).

## 16. Build steps (coder briefs)

**C0 Tooling (now).** Add dev deps (`vue-tsc`, `@vitejs/plugin-vue`) to `packages/vue`, `sideEffects: false`, core
dependency, scripts from section 12. Prove vue-tsc runs with the repo TypeScript or the package-local fallback. Done:
`bun run --filter @hig-design/vue typecheck` passes on the stub.

**C1 Runtime (now, parallel to C0).** Write `packages/vue/src/runtime.ts`: `defineWrapper(spec)`, serialiser (section 4),
slot helper (section 7), model binding (section 6), `expose({ el })`, `WrapperComponent<P, E, S>` type that types event
handler props and slots. No DOM access at module load. Hand-write a temporary switch spec in a test fixture (not in
`src`) to test it. Tests B2, B4-B7 on that fixture.

**C2 Generator (after G25 model.ts lands).** `scripts/wrappers/vue.ts` on top of `model.ts`: writes section 3 files,
`--check` mode, deterministic order, imports for `typeReferences`. Regenerate, commit output (per `Q-V3`). Tests U1, U2.

**C3 Tests and CI (after C2).** Remaining tests from section 14 against generated wrappers, CI wiring (section 13),
timings file. Run each new test file once locally.

## 17. Open choices

All answered: G26-a (wrapper registers on first use), G26-b (plain `v-model`), G26-c (`GlassSwitch` +
`GlassSwitchElement`), G26-d (refused change flips back). Q-V3: gitignored output.
