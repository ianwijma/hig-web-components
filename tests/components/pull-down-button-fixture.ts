// Bundled and loaded in a real browser by pull-down-button.test.ts.
// The classes are imported from their own files: this module must define nothing by itself.
import { configure, define, resetConfig } from '../../packages/core/src/index';
import { GlassPullDownButton } from '../../packages/core/src/components/pull-down-button/pull-down-button';
import { tablerSettings } from '../../packages/core/src/icons/tabler.generated';

const api = {
  configure,
  resetConfig,
  /** The button registers its menu, items, surface, spinner and icon first (G26-e). */
  defineAll: () => define(GlassPullDownButton),
  GlassPullDownButton,
  /** Sets the settings icon on every `glass-tabler-icon` of the page (the icon is a property, not an attribute). */
  giveIcons: () => {
    for (const icon of document.querySelectorAll<HTMLElement & { icon?: unknown }>('glass-tabler-icon')) icon.icon = tablerSettings;
  },
};

declare global {
  interface Window {
    glassPullDown: typeof api;
  }
}

window.glassPullDown = api;
