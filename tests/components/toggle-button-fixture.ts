// Bundled and loaded in a real browser by toggle-button.test.ts.
import {
  configure,
  define,
  GlassSpinner,
  GlassSurface,
  GlassTablerIcon,
  GlassToggleButton,
  resetConfig,
} from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassToggleButton, GlassSurface, GlassSpinner, GlassTablerIcon),
};

declare global {
  interface Window {
    glassToggle: typeof api;
  }
}

window.glassToggle = api;
