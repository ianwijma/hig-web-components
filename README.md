<p align="center">
  <a href="https://ianwijma.github.io/hig-web-components/">
    <img src="docs/img/readme-banner.png" alt="Examples from the Storybook: list, glass surfaces, switches, buttons, badges, a glass button group, chips, avatars, checkboxes and radio buttons" width="100%">
  </a>
</p>

# HIG Web Components

Web components that look, feel and move like Apple's native UI, Liquid Glass included.
Plain TypeScript custom elements, with React and Vue wrappers.

**[Open the Storybook](https://ianwijma.github.io/hig-web-components/)** to see and try every component.

> Work in progress. Nothing is published to npm yet.

## Storybook

Every component has a page with its docs, sizes and states. The toolbar switches between iOS and macOS, light and dark, and the glass renderer (CSS, SVG or WebGL).

| | |
| --- | --- |
| Online | <https://ianwijma.github.io/hig-web-components/> (follows `develop`) |
| Local | `bun install`, then `bun run storybook`, then open <http://localhost:6006> |

## Use

```ts
import { define, GlassButton } from '@hig-design/core';
import '@hig-design/core/tokens.css';

define(GlassButton);
```

```html
<glass-button>Button</glass-button>
```

## Packages

| Package | What |
| --- | --- |
| `@hig-design/core` | The custom elements, tokens and icons |
| `@hig-design/react` | React components |
| `@hig-design/vue` | Vue components |

## Develop

| Command | Does |
| --- | --- |
| `bun run storybook` | Storybook on port 6006 |
| `bun run build` | Build all packages |
| `bun run typecheck` | Type-check everything |
| `bun run test:unit` | Unit tests |
| `bun run test:browser` | Browser tests |
| `bun run test:visual:docker` | Screenshot tests of every story |

More in [docs/](docs/): [conventions](docs/conventions.md), [decisions](docs/decisions.md) and the [HIG research](docs/hig/README.md).
