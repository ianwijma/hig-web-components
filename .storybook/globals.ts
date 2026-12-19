import type { Decorator, Preview } from '@storybook/web-components-vite';
import { configure, getConfig, resetConfig } from '../packages/core/src/config/store';
import {
  CONTRAST_VALUES,
  GLASS_LEVELS,
  SETTINGS,
  TRANSPARENCY_VALUES,
  type GlassSettings,
} from '../packages/core/src/config/settings';

/** Settings the toolbar switches, one global each (same name as the G3 setting). */
const TOOLBAR_NAMES = [
  'platform',
  'colorScheme',
  'renderer',
  'glassLevel',
  'accent',
  'motion',
  'textSizing',
  'contrast',
  'transparency',
] as const;
type ToolbarName = (typeof TOOLBAR_NAMES)[number];

/** A phone-width window: the toolbar shows icons only, so all dropdowns fit. */
const NARROW = typeof matchMedia === 'function' && matchMedia('(max-width: 600px)').matches;

/** Items of every dropdown. Glass levels come from the G3 placeholder, accent has two custom colours. */
const ITEMS: Record<ToolbarName, readonly string[]> = {
  platform: ['auto', 'ios', 'macos'],
  colorScheme: ['auto', 'light', 'dark'],
  renderer: ['css', 'svg', 'webgl', 'auto'],
  glassLevel: GLASS_LEVELS,
  // Custom items are CSS colour names. Both pass axe on the test element in light and dark.
  accent: ['apple-blue', 'browser', 'teal', 'crimson'],
  motion: ['auto', 'full', 'reduced', 'none'],
  textSizing: ['scalable', 'fixed'],
  contrast: CONTRAST_VALUES,
  transparency: TRANSPARENCY_VALUES,
};

const TITLES: Record<ToolbarName, string> = {
  platform: 'Platform',
  colorScheme: 'Colour scheme',
  renderer: 'Renderer',
  glassLevel: 'Glass level',
  accent: 'Accent',
  motion: 'Motion',
  textSizing: 'Text sizing',
  contrast: 'Contrast',
  transparency: 'Transparency',
};

/** Icon names Storybook accepts in a toolbar. */
type ToolbarIcon = NonNullable<NonNullable<NonNullable<Preview['globalTypes']>[string]['toolbar']>['icon']>;

const ICONS: Record<ToolbarName, ToolbarIcon> = {
  platform: 'mobile',
  colorScheme: 'mirror',
  renderer: 'cpu',
  glassLevel: 'copy',
  accent: 'paintbrush',
  motion: 'play',
  textSizing: 'edit',
  contrast: 'contrast',
  transparency: 'eye',
};

/** Toolbar dropdowns. */
export const globalTypes = Object.fromEntries(
  TOOLBAR_NAMES.map((name) => [
    name,
    {
      description: TITLES[name],
      toolbar: {
        // No title on a phone: the button is the icon alone, the menu still names the values.
        ...(NARROW ? {} : { title: TITLES[name] }),
        icon: ICONS[name],
        items: ITEMS[name].map((value) => ({
          value,
          title: name === 'accent' && value !== 'apple-blue' && value !== 'browser' ? `Custom: ${value}` : value,
        })),
        dynamicTitle: !NARROW,
      },
    },
  ]),
);

/** Defaults come from the settings table (A2), so a default global sets nothing. */
export const initialGlobals: Record<ToolbarName, string> = Object.fromEntries(
  TOOLBAR_NAMES.map((name) => [name, String(SETTINGS[name].default)]),
) as Record<ToolbarName, string>;

/** The toolbar choices that differ from the default, by setting name. */
function toolbarValues(globals: Record<string, unknown>): Record<string, string> {
  const values: Record<string, string> = {};
  for (const name of TOOLBAR_NAMES) {
    const value = globals[name] as string | undefined;
    if (value !== undefined && value !== String(SETTINGS[name].default)) values[name] = value;
  }
  return values;
}

/**
 * The story in its own frame, as tall as its content. Used on a docs page for a story that
 * changes the global config, so the change stays inside the frame.
 */
function storyFrame(id: string, name: string, values: Record<string, string>): HTMLIFrameElement {
  const url = new URL(location.pathname, location.href);
  url.searchParams.set('viewMode', 'story');
  url.searchParams.set('id', id);
  const globals = Object.entries(values).map(([key, value]) => `${key}:${value}`);
  if (globals.length) url.searchParams.set('globals', globals.join(';'));

  const frame = document.createElement('iframe');
  frame.title = name;
  frame.src = url.href;
  frame.style.cssText = 'display: block; inline-size: 100%; block-size: 80px; border: 0;';
  frame.addEventListener('load', () => {
    const page = frame.contentDocument?.documentElement;
    if (!page) return;
    const fit = () => {
      frame.style.blockSize = `${page.scrollHeight}px`;
    };
    new ResizeObserver(fit).observe(frame.contentDocument.body);
    fit();
  });
  return frame;
}

/**
 * Applies the toolbar to G3 with `configure()`. A global at its default (or missing) is
 * passed as `undefined`, which removes the setting, so default stories render as before.
 * Storybook renders again on a globals change, so mounted components update live.
 *
 * A docs page renders all stories of a component in one document. A story that calls
 * `configure()` itself (Increase Contrast, Reduce Transparency) would switch the whole page,
 * so on a docs page such a story is shown in its own frame and the page keeps the toolbar config.
 */
export const applyGlobals: Decorator = (story, context) => {
  const values = toolbarValues(context.globals);
  const apply = () => {
    // Start clean so a setting a story configured cannot leak into the next story.
    resetConfig();
    configure(values as Partial<GlassSettings>);
  };
  apply();
  if (context.viewMode !== 'docs') return story();

  const before = JSON.stringify(getConfig());
  const rendered = story();
  if (JSON.stringify(getConfig()) === before) return rendered;
  apply();
  return storyFrame(context.id, context.name, values);
};
