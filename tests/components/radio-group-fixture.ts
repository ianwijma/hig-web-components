// Bundled and loaded in a real browser by radio-group.test.ts.
import { configure, define, GlassRadio, GlassRadioGroup, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassRadioGroup, GlassRadio),
  defineGroup: () => define(GlassRadioGroup),
  defineRadio: () => define(GlassRadio),
};

declare global {
  interface Window {
    glassRadioGroup: typeof api;
  }
}

window.glassRadioGroup = api;
