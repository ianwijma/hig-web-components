import type { StoryObj } from '@storybook/web-components-vite';
import { CONTROL_SIZES } from '../packages/core/src/glass-element';
import { resolveArgs, type Manifest, type ResolvedArgs } from './args';

/** One component's story setup. A story file holds one of these and passes it to the three story helpers. */
export interface ComponentStories {
  /** Tag name of the component, for example `glass-button`. */
  tag: string;
  /** Registers the component, usually `() => define(GlassButton)`. Called on every render, safe to repeat. */
  register?: () => void;
  /** Attributes of the Default story. They show up as editable controls. */
  args?: Record<string, unknown>;
  /** Light DOM content of every element (text or markup). */
  content?: string;
  /** One row of the States story per entry. `properties` are for values that have no attribute. */
  states: { name: string; attributes: Record<string, string | boolean>; properties?: Record<string, unknown> }[];
  /** The size axis of the Sizes story columns. Default: the `control-size` attribute with every control size. */
  sizes?: { attribute: string; values: readonly string[] };
  /** Draw the Default story on the page background (`wrapper()`), for a component whose own look is translucent and has no fill behind its text. */
  page?: boolean;
}

/** Platforms shown as rows of the Sizes story. */
const SIZE_PLATFORMS = ['ios', 'macos'] as const;
const STYLES = `
.glass-story { padding: var(--glass-space-content); background: var(--glass-color-background); color: var(--glass-color-label); font: var(--glass-font-body-weight) var(--glass-font-footnote-size) / var(--glass-font-footnote-line-height) var(--glass-font-sans); }
.glass-story-row { display: flex; align-items: center; gap: var(--glass-space-content); margin-block-end: var(--glass-space-content); }
.glass-story-label { flex: none; inline-size: 120px; }
.glass-story-grid { display: grid; grid-template-columns: 120px repeat(var(--glass-story-count, 3), max-content); align-items: center; gap: var(--glass-space-content); }
.glass-story-cell-label { display: none; }
/*
 * Phone width: nothing sits side by side that does not fit.
 * A state row keeps its label beside the element when both fit, else the element goes under it. The Sizes grid is one list per platform:
 * the platform as a heading, then each size as a caption next to its element.
 */
@media (max-width: 600px) {
  .glass-story { padding: 8px; }
  .glass-story-label { inline-size: auto; }
  .glass-story-row { flex-wrap: wrap; gap: 4px 8px; }
  .glass-story-row > .glass-story-label { inline-size: 96px; }
  .glass-story-sizes { grid-template-columns: max-content minmax(0, 1fr); justify-items: start; gap: 8px; }
  .glass-story-sizes > .glass-story-head { display: none; }
  .glass-story-sizes > .glass-story-platform { grid-column: 1 / -1; font-weight: var(--glass-font-emphasized-weight, 600); }
  .glass-story-sizes > .glass-story-cell-label { display: block; }
}
`;

// main.ts generates the manifest (gitignored). A glob import keeps typecheck working before it exists.
const manifests = import.meta.glob<Manifest>('../.storybook/generated/custom-elements.json', {
  eager: true,
  import: 'default',
});
const manifest = manifests['../.storybook/generated/custom-elements.json'];

/** Story args as attributes and properties, through the manifest (see `resolveArgs`). */
function toAttributes(tag: string, args: Record<string, unknown>): ResolvedArgs {
  return resolveArgs(manifest, tag, args);
}

/**
 * Builds one element. A `true` attribute is set empty, a `false` one is left out.
 *
 * @param tag - Tag name of the component.
 * @param attributes - Attributes to set.
 * @param content - Optional light DOM content (markup).
 * @param properties - Properties to set, for args that have no attribute.
 */
export function renderComponent(
  tag: string,
  attributes: Record<string, string | boolean>,
  content?: string,
  properties: Record<string, unknown> = {},
): HTMLElement {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === false) continue;
    element.setAttribute(name, value === true ? '' : value);
  }
  Object.assign(element, properties);
  if (content !== undefined) element.innerHTML = content;
  return element;
}

/** A page-like wrapper with the story styles, so every story reads the same way. */
export function wrapper(): HTMLElement {
  const root = document.createElement('div');
  root.className = 'glass-story';
  const style = document.createElement('style');
  style.textContent = STYLES;
  root.append(style);
  return root;
}

function label(text: string, role = ''): HTMLElement {
  const element = document.createElement('span');
  element.className = `glass-story-label ${role}`.trim();
  element.textContent = text;
  return element;
}

/**
 * Wraps a story so every `label` attribute in it is unique ("Sidebar 1", "Sidebar 2"). A landmark name must be unique on the
 * page (axe `landmark-unique`), and the States and Sizes helpers repeat one label for every element they make.
 */
export function uniqueLabels(story: StoryObj): StoryObj {
  return {
    ...story,
    render: (args, context) => {
      const root = (story.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
      root.querySelectorAll('[label]').forEach((element, index) => element.setAttribute('label', `${element.getAttribute('label')} ${index + 1}`));
      return root;
    },
  };
}

/** Default story: one element. `config.args` are its attributes and editable in the controls. */
export function defaultStory(config: ComponentStories): StoryObj {
  return {
    args: config.args ?? {},
    render: (args) => {
      config.register?.();
      const { attributes, properties } = toAttributes(config.tag, args as Record<string, unknown>);
      const element = renderComponent(config.tag, attributes, config.content, properties);
      if (!config.page) return element;
      const root = wrapper();
      root.append(element);
      return root;
    },
  };
}

/** States story: one labelled row per state in `config.states`. */
export function statesStory(config: ComponentStories): StoryObj {
  return {
    render: () => {
      config.register?.();
      const root = wrapper();
      for (const state of config.states) {
        const row = document.createElement('div');
        row.className = 'glass-story-row';
        row.append(label(state.name), renderComponent(config.tag, state.attributes, config.content, state.properties));
        root.append(row);
      }
      return root;
    },
  };
}

/**
 * Puts the rows of a States story side by side, as many as fit at `minWidth` px each. For tall elements whose rows use `content-visibility`:
 * the browser draws those only near the window, so a story taller than the window would have empty rows in its picture.
 */
export function sideBySide(story: StoryObj, minWidth: number): StoryObj {
  return {
    ...story,
    render: (args, context) => {
      const root = (story.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
      root.style.display = 'grid';
      root.style.gridTemplateColumns = `repeat(auto-fill, minmax(min(100%, ${minWidth}px), 1fr))`;
      return root;
    },
  };
}

/** Sizes story: a grid of platform (iOS, macOS rows) by size (columns: `config.sizes`, default every control size). */
export function sizesStory(config: ComponentStories): StoryObj {
  const { attribute, values } = config.sizes ?? { attribute: 'control-size', values: CONTROL_SIZES };
  return {
    render: () => {
      config.register?.();
      const root = wrapper();
      const grid = document.createElement('div');
      grid.className = 'glass-story-grid glass-story-sizes';
      grid.style.setProperty('--glass-story-count', String(values.length));
      // The head row is for wide screens; on a phone every element has its own caption instead (see STYLES).
      for (const head of ['', ...values]) grid.append(label(head, 'glass-story-head'));
      for (const platform of SIZE_PLATFORMS) {
        grid.append(label(platform, 'glass-story-platform'));
        for (const size of values) {
          const resolved = toAttributes(config.tag, config.args ?? {});
          const attributes = { ...resolved.attributes, platform, [attribute]: size };
          const caption = document.createElement('span');
          caption.className = 'glass-story-cell-label';
          caption.textContent = size;
          grid.append(caption);
          grid.append(renderComponent(config.tag, attributes, config.content, resolved.properties));
        }
      }
      root.append(grid);
      return root;
    },
  };
}
