// Bundled and loaded in a real browser by disclosure-base.test.ts, disclosure-button.test.ts and accordion.test.ts.
import { configure, define, GlassAccordion, GlassDisclosureButton, GlassDisclosureGroup, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassDisclosureGroup, GlassDisclosureButton, GlassAccordion),
};

declare global {
  interface Window {
    glassDisclosureBase: typeof api;
  }
}

window.glassDisclosureBase = api;
