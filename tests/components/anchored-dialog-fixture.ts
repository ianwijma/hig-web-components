// Bundled and loaded in a real browser by the tests that use anchored-dialog-harness.ts (action sheet, activity view, panels). Test only, never part of the library.
import {
  configure,
  define,
  GlassActionSheet,
  GlassActivityView,
  GlassAlert,
  GlassBackdrop,
  GlassHudPanel,
  GlassPanel,
  GlassSheet,
  GlassSlider,
  registerRenderer,
  resetConfig,
  webglRenderer,
} from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  registerWebgl: () => registerRenderer(webglRenderer),
  /** Defines the tags and the elements they use, the modals that the nesting tests open next to them, and a glass control to slot. */
  defineAll: () => define(GlassActionSheet, GlassActivityView, GlassSheet, GlassPanel, GlassHudPanel, GlassAlert, GlassSlider, GlassBackdrop),
};

declare global {
  interface Window {
    glassDialogs: typeof api;
  }
}

window.glassDialogs = api;
