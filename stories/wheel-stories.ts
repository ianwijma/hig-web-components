// Storybook only. Never import this from `packages/*/src`.
// The stories every wheel picker has (S27): right-to-left, the glass band at every level, and the accessibility settings.
import type { StoryObj } from '@storybook/web-components-vite';
import { GLASS_LEVELS } from '../packages/core/src/config/settings';
import { configure } from '../packages/core/src/config/store';
import { glassPage } from './glass-page';
import { holdFocus } from './press';
import { renderComponent, statesStory, wrapper, type ComponentStories } from './template';

type Attributes = Record<string, string | boolean>;

/** Every picker in a story has this width, so the pictures compare. */
export const WHEEL_WIDTH = 'inline-size: 280px;';

/** A row of pickers that wraps, each with a caption. */
function gallery(cells: { caption: string; element: HTMLElement }[], box: () => HTMLElement = () => document.createElement('div')): HTMLElement {
  const root = wrapper();
  const grid = document.createElement('div');
  grid.setAttribute('style', `display: flex; flex-wrap: wrap; gap: var(--glass-space-content);`);
  for (const { caption, element } of cells) {
    const cell = document.createElement('div');
    const label = document.createElement('div');
    label.textContent = caption;
    const around = box();
    around.append(element);
    cell.append(label, around);
    grid.append(cell);
  }
  root.append(grid);
  return root;
}

/** The States story plus a row with keyboard focus on the first wheel. */
export function wheelStatesStory(config: ComponentStories): StoryObj {
  const plain = statesStory(config);
  return {
    render: (args, context) => {
      const root = (plain.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
      const row = document.createElement('div');
      row.className = 'glass-story-row';
      const label = document.createElement('span');
      label.className = 'glass-story-label';
      label.textContent = 'focus-visible';
      const element = renderComponent(config.tag, config.states[0]!.attributes, config.content) as HTMLElement & { updateComplete: Promise<unknown> };
      void element.updateComplete.then(() => holdFocus(element.shadowRoot!.querySelector('.wheel')!));
      row.append(label, element);
      root.append(row);
      return root;
    },
  };
}

/** Right-to-left text, on both platforms. */
export function wheelRtlStory(config: ComponentStories, attributes: Attributes): StoryObj {
  return {
    render: () => {
      config.register?.();
      const root = gallery(
        ['ios', 'macos'].map((platform) => ({ caption: platform, element: renderComponent(config.tag, { ...attributes, platform }, config.content) })),
      );
      root.setAttribute('dir', 'rtl');
      return root;
    },
  };
}

/** The glass band at every glass level, over two flat colours. */
export function wheelGlassStory(config: ComponentStories, attributes: Attributes): StoryObj {
  return {
    render: () => {
      config.register?.();
      return gallery(
        GLASS_LEVELS.map((level) => ({
          caption: level,
          element: renderComponent(config.tag, { ...attributes, variant: 'glass', 'glass-level': level, 'color-scheme': 'light' }, config.content),
        })),
        () => {
          // A `glass-backdrop`, so the toolbar can switch this story to WebGL too.
          const page = glassPage();
          page.style.display = 'block';
          return page;
        },
      );
    },
  };
}

/** The picker under a global setting: flat, glass and disabled, on both platforms. */
export function wheelSettingStory(config: ComponentStories, attributes: Attributes, setting: Parameters<typeof configure>[0]): StoryObj {
  return {
    render: () => {
      config.register?.();
      configure(setting);
      return gallery(
        ['ios', 'macos'].flatMap((platform) =>
          [{ name: 'flat' }, { name: 'glass', variant: 'glass' }, { name: 'disabled', disabled: true }].map(({ name, ...extra }) => ({
            caption: `${platform}, ${name}`,
            element: renderComponent(config.tag, { ...attributes, ...(extra as Attributes), platform }, config.content),
          })),
        ),
      );
    },
  };
}
