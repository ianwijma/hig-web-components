// Bundled and loaded in a real browser by button.test.ts.
import {
  configure,
  define,
  GlassButton,
  GlassSpinner,
  GlassSurface,
  GlassTablerIcon,
  resetConfig,
} from '../../packages/core/src/index';
import { tablerShoppingCart } from '../../packages/core/src/icons/tabler.generated';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassButton, GlassSurface, GlassSpinner, GlassTablerIcon),
  /** Sets the cart icon on every `glass-tabler-icon` of the page (the icon is a property, not an attribute). */
  giveIcons: () => {
    for (const icon of document.querySelectorAll<GlassTablerIcon>('glass-tabler-icon')) icon.icon = tablerShoppingCart;
  },
};

declare global {
  interface Window {
    glassButton: typeof api;
  }
}

window.glassButton = api;
