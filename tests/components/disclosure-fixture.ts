// Bundled and loaded in a real browser by disclosure.test.ts.
import { configure, define, resetConfig } from '../../packages/core/src/index';
import { GlassDisclosureChevron } from '../../packages/core/src/components/disclosure-chevron/disclosure-chevron';
import { GlassDisclosureTriangle } from '../../packages/core/src/components/disclosure-triangle/disclosure-triangle';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassDisclosureTriangle, GlassDisclosureChevron),
};

declare global {
  interface Window {
    glassDisclosure: typeof api;
  }
}

window.glassDisclosure = api;
