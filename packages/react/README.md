# @hig-design/react

React 19 components for `@hig-design/core`. Each custom element has a wrapper of the same name (`GlassButton`,
`GlassSwitch`, ...), generated from the Custom Elements Manifest. Server rendering and hydration work.

```sh
bun add @hig-design/react @hig-design/core react react-dom
```

```tsx
import { useState } from 'react';
import { GlassButton, GlassSwitch, GlassTablerIcon } from '@hig-design/react';
import { tablerHome } from '@hig-design/core/icons/tabler';

export function Example() {
  const [on, setOn] = useState(false);
  return (
    <form onSubmit={(e) => e.preventDefault()}>
      <GlassSwitch checked={on} onChange={(e) => setOn(e.currentTarget.checked)} />
      <GlassButton variant="glass" controlSize="small" colorScheme="dark">
        <GlassTablerIcon slot="icon" icon={tablerHome} />
        Save
      </GlassButton>
    </form>
  );
}
```

**Registration.** Rendering a wrapper registers its element and the parts it is made of (a `GlassButton` brings
`glass-surface` and `glass-spinner`), the first time it renders, in the browser only. You never call `define()`.
Importing `@hig-design/react` registers nothing (it is side-effect free, so unused wrappers are tree-shaken),
and server rendering registers nothing either.

**Next.js App Router.** The modules that hold the components and the runtime start with `'use client'`, so server
components can import the wrappers (a client component renders them; the server HTML is the same). The entry
(`index.js`) has no directive: it only re-exports, and Next.js (webpack) rejects `export *` in a client module.
Plain Node ignores the directive: a bundler must read it.

## The rules

1. **Names.** The wrapper is `GlassButton`; the element class is the type `GlassButtonElement` (use it for `ref`).
2. **Settings are camelCase props.** An attribute-only setting such as `color-scheme` is the prop `colorScheme`
   and becomes the attribute `color-scheme`. Properties keep their name (`controlSize`).
3. **Controlled values work like `<input>`.** `checked={on}` with `onChange` is enforced: if your handler does not
   accept the change, the element goes back to the prop. `defaultChecked` makes it uncontrolled. A controlled
   value also survives `form.reset()` (and the reset React 19 does after a form `action`): the element is put back
   to the prop, unless a handler cancelled the reset. An uncontrolled one resets to its default.
4. **Custom events are `onGlass...` props** (camelCase of the full event name): `glass-detent-change` is
   `onGlassDetentChange`, called with the `CustomEvent`. Native events (`onClick`, `onInput`, `onChange`,
   `onSubmit`) are React's own.
5. **Events that do not bubble work too, with the native event.** React listens to `onInvalid`, `onToggle`,
   `onBeforeToggle`, `onClose`, `onCancel`, `onLoad`, `onError` and the media events (`onPlay`, `onCanPlay`...) only
   on its own tags, so on a custom element they would never fire. The wrappers listen themselves. Their handlers get
   the native DOM event, not a React synthetic event: a `ToggleEvent` for `onToggle` and `onBeforeToggle`, an `Event`
   for the others (`e.nativeEvent` does not exist). Like React does for a `<div onLoad>`, the handler also runs for
   such an event of a child (an `<img>` inside). `onScroll`, `onScrollEnd` and the `...Capture` variants are React's own.
6. **Named slots are children with `slot="name"`**, as in plain HTML: `<GlassTablerIcon slot="icon" ... />`.
   There are no slot props.

Read-only properties (`resolvedPlatform`) are not props; reach them through a `ref`.

## Known limit

A wrapper inside a Suspense boundary that hydrates after the same tag was used elsewhere on the page may log a
dev-only React warning that some attributes of the server HTML did not match: the element was already defined
and upgraded, and wrote its own attributes into the still dehydrated HTML. The page ends correct (same elements,
no client re-render, events work). Real mismatches, a different text for example, are still reported and
recovered by React as usual. Giving both `defaultChecked` and `checked` to a switch logs the same kind of warning
on hydration (React warns about that mix for `<input>` too).

## Regenerate

`src/components.ts` is generated and not committed. `bun install` (postinstall) and the package build make it;
after changing a component run:

```sh
bun run wrappers
```
