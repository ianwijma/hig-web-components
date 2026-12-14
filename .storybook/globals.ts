import type { Decorator, Preview } from '@storybook/web-components-vite';
import { configure, resetConfig } from '../packages/core/src/config/store';
import { GLASS_LEVELS, SETTINGS, type GlassSettings } from '../packages/core/src/config/settings';

/** Settings the toolbar switches, one global each (same name as the G3 setting). */
const TOOLBAR_NAMES = ['platform', 'colorScheme', 'renderer', 'glassLevel', 'accent', 'motion', 'textSizing'] as const;
type ToolbarName = (typeof TOOLBAR_NAMES)[number];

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
};

const TITLES: Record<ToolbarName, string> = {
  platform: 'Platform',
  colorScheme: 'Colour scheme',
  renderer: 'Renderer',
  glassLevel: 'Glass level',
  accent: 'Accent',
  motion: 'Motion',
  textSizing: 'Text sizing',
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
};

/** Toolbar dropdowns. */
export const globalTypes = Object.fromEntries(
  TOOLBAR_NAMES.map((name) => [
    name,
    {
      description: TITLES[name],
      toolbar: {
        title: TITLES[name],
        icon: ICONS[name],
        items: ITEMS[name].map((value) => ({
          value,
          title: name === 'accent' && value !== 'apple-blue' && value !== 'browser' ? `Custom: ${value}` : value,
        })),
        dynamicTitle: true,
      },
    },
  ]),
);

/** Defaults come from the settings table (A2), so a default global sets nothing. */
export const initialGlobals: Record<ToolbarName, string> = Object.fromEntries(
  TOOLBAR_NAMES.map((name) => [name, String(SETTINGS[name].default)]),
) as Record<ToolbarName, string>;

/**
 * Applies the toolbar to G3 with `configure()`. A global at its default (or missing) is
 * passed as `undefined`, which removes the setting, so default stories render as before.
 * Storybook renders again on a globals change, so mounted components update live.
 */
export const applyGlobals: Decorator = (story, context) => {
  // Start clean so a setting a story configured cannot leak into the next story.
  resetConfig();
  const values: Record<string, unknown> = {};
  for (const name of TOOLBAR_NAMES) {
    const value = context.globals[name] as string | undefined;
    if (value !== undefined && value !== String(SETTINGS[name].default)) values[name] = value;
  }
  configure(values as Partial<GlassSettings>);
  return story();
};
