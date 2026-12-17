// Bundled and loaded in a real browser by popover.test.ts.
import {
  configure,
  define,
  GlassButton,
  GlassConfig,
  registerRenderer,
  resetConfig,
  setGlassBackdrop,
  webglRenderer,
} from '../../packages/core/src/index';
import { GlassPopover } from '../../packages/core/src/components/popover/popover';
import { upgradeProperties } from '../../packages/core/src/mixins/upgrade-properties';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassPopover, GlassButton, GlassConfig),
  /** Registers the webgl renderer (svg is built in), so a surface can be switched to it. */
  useRenderers: () => {
    registerRenderer(webglRenderer);
    const canvas = document.createElement('canvas');
    canvas.width = 8;
    canvas.height = 8;
    setGlassBackdrop(canvas);
  },
  upgradeProperties,
};

declare global {
  interface Window {
    glassPopoverComponent: typeof api;
  }
}

window.glassPopoverComponent = api;
