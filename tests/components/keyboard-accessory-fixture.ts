// Bundled and loaded in a real browser by keyboard-accessory.test.ts.
import {
  configure,
  define,
  GlassButton,
  GlassConfig,
  GlassKeyboardAccessory,
  GlassSheet,
  GlassTextField,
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
    for (const element of [GlassConfig, GlassKeyboardAccessory, GlassButton, GlassTextField, GlassSheet]) define(element);
  },
};

declare global {
  interface Window {
    glassKeyboardAccessory: typeof api;
  }
}

window.glassKeyboardAccessory = api;
