// Bundled and loaded in a real browser by combo-box.test.ts.
import { configure, define, GlassComboBox, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassComboBox),
};

declare global {
  interface Window {
    glassComboBox: typeof api;
  }
}

window.glassComboBox = api;
