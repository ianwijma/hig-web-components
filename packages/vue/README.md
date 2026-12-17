# @hig-design/vue

Vue 3 components for [`@hig-design/core`](../core). One component per custom element, generated from the Custom
Elements Manifest: typed props, events, slots and `v-model` on form controls. Vue 3.5.27 or later (the server renderer writes the `^attr` keys the wrappers use as plain attributes from that
version; 3.4 to 3.5.26 write a literal `^name` attribute).

## Install

```sh
bun add @hig-design/vue @hig-design/core vue
```

## Registration

Each wrapper registers its own element the first time it is set up, with core's `define()`, before the element is
created. Your app does not call `define()` for the elements it wraps.

- Importing `@hig-design/vue` has no side effect: nothing is registered on import, unused components tree-shake away,
  and the package loads on the server.
- Registration happens in the browser only. On the server the wrappers write plain markup (see below).
- If your app already called `define(GlassSwitch)`, that is fine: `define()` registers each element once.

- `define()` also registers the parts an element is made of (a switch uses `glass-surface`, a button uses
  `glass-surface` and `glass-spinner`), so the wrappers need nothing more.

## Use

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { GlassButton, GlassSwitch } from '@hig-design/vue';

const wifi = ref(false);
function save(event: SubmitEvent) {}
</script>

<template>
  <form @submit.prevent="save">
    <GlassSwitch v-model="wifi" name="wifi" motion="none" />
    <GlassButton name="action" value="save">Save</GlassButton>
  </form>
</template>
```

### Props

- Props use the camelCase of the attribute: `control-size` is `controlSize`, `button-role` is `buttonRole`.
- Settings and fields that have an attribute are written as attributes (`true` is a present attribute, `false`,
  `null` and `undefined` remove it). Objects, arrays, functions and fields without an attribute are written as
  properties, for example the `icon` of `GlassTablerIcon` or the `gradient` object of `GlassBackdrop` (a JSON text
  for `gradient` is still written as the attribute). Where a prop can be both, the value decides.
- `GlassSwitch` `defaultChecked` is the initial state (attribute `checked`). The live state is the `v-model`.

### v-model

Form controls bind with plain `v-model` (`modelValue`, `update:modelValue`). Today that is `GlassSwitch` (`checked`).

- The model updates on the element's native `input` and `change` (one update per toggle).
- The app sets the model: the element follows, and no `input` or `change` fires (as on a native control).
- The app refuses a change in its handler: the element flips back to the app's value.
- A form reset (`form.reset()`, a reset button, `<GlassButton type="reset">`) puts the model back to `defaultChecked`.
- `v-model.trim`, `.number` and `.lazy` are understood: the element value is compared as the app would receive it,
  so a text the app gets back unchanged is not rewritten, and `.lazy` updates on `change` only.
- Without `v-model` the element is uncontrolled.

### Events

Listeners are real DOM listeners on the element, so `.prevent`, `.stop`, `.capture` and `.once` work as on any
element, and the handler gets the real event:

```vue
<GlassSwitch @change="(event: Event) => log(event)" @click.prevent="noop" />
<GlassSwitch @glass-test="(event: CustomEvent) => log(event.detail)" />
```

Custom events keep their `glass-` name: `@glass-test` listens for `glass-test` (a kebab-case event name in a
template becomes `onGlassTest`, which Vue turns back into `glass-test`). Events the manifest lists are typed
(`onChange` is `(event: Event) => void`, a custom event gets its `CustomEvent<...>` type); other events (`click`,
`submit` on a form) work as usual.
A `GlassButton` submits its form: use `@submit.prevent` on the form, and `@click.prevent` on the button or on an
ancestor to stop it.

### Slots

Slots from the manifest are typed. The default slot is the content, a named slot is `<template #icon>`:

```vue
<script setup lang="ts">
import { tablerShoppingCart } from '@hig-design/core/icons/tabler';
import { GlassButton, GlassTablerIcon } from '@hig-design/vue';
</script>

<template>
  <GlassButton>
    <template #icon><GlassTablerIcon :icon="tablerShoppingCart" /></template>
    Buy
  </GlassButton>
</template>
```

Elements and components in a named slot get the `slot` attribute. Text in a named slot is wrapped in a
`<span slot="icon" style="display: contents">`.

### The element

`class`, `style` and other attributes fall through to the element. The component exposes the element as `el`:

```vue
<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { GlassSwitch, type GlassSwitchElement } from '@hig-design/vue';

const sw = ref<InstanceType<typeof GlassSwitch> | null>(null);
onMounted(() => (sw.value!.el as GlassSwitchElement).focus());
</script>
```

Each element class is re-exported as `Glass<Name>Element`, for `instanceof` and for typing.

Known limit: with `moduleResolution: "nodenext"`, types that come from `@hig-design/core` do not resolve yet (its `.d.ts` files have extensionless relative imports); `bundler` works.

## Server rendering

`renderToString` writes the tag, the attribute props and the light-DOM children, and no shadow DOM:

```html
<glass-switch name="wifi" motion="none"></glass-switch>
<glass-button name="action" value="save">Save</glass-button>
```

Property-only values (`v-model`, the tabler `icon`) are left out on the server. The client sets them when it
hydrates, with no mismatch warning. The element draws once the client has set up the wrapper, which registers it.

## Regenerating

The components are generated and not committed (`packages/vue/src/components.ts`). Build, typecheck and the tests
generate them first. To regenerate by hand:

```sh
bun run wrappers --only vue
```
