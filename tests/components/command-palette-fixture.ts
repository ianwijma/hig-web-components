// Bundled and loaded in a real browser by command-palette.test.ts. Test only, never part of the library.
import {
  configure,
  define,
  GlassAlert,
  GlassButton,
  GlassCommandPalette,
  GlassConfig,
  GlassKbd,
  GlassSheet,
  GlassTablerIcon,
  registerRenderer,
  resetConfig,
  setGlassBackdrop,
  webglRenderer,
} from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  setGlassBackdrop,
  defineAll: () => {
    registerRenderer(webglRenderer);
    define(GlassConfig, GlassCommandPalette, GlassKbd, GlassTablerIcon, GlassButton, GlassSheet, GlassAlert);
  },
};

declare global {
  interface Window {
    glassPalette: typeof api;
  }
}

window.glassPalette = api;
