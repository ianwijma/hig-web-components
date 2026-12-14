import type { Decorator } from '@storybook/web-components-vite';
import { configure } from '../packages/core/src/config/store';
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
  // The colour tokens only exist inside component shadow roots, so the custom items are CSS names.
  accent: ['apple-blue', 'browser', 'purple', 'green'],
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

const ICONS: Record<ToolbarName, string> = {
  platform: 'mobile',
  colorScheme: 'mirror',
  renderer: 'cpu',
  glassLevel: 'layers',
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
  const values: Record<string, unknown> = {};
  for (const name of TOOLBAR_NAMES) {
    const value = context.globals[name] as string | undefined;
    values[name] = value === undefined || value === String(SETTINGS[name].default) ? undefined : value;
  }
  configure(values as Partial<GlassSettings>);
  return story();
};
