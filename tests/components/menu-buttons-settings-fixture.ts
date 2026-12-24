// Bundled and loaded in a real browser by menu-buttons-settings.test.ts.
// The classes are imported from their own files: this module must define nothing by itself.
import { configure, define, GlassConfig, registerRenderer, resetConfig, setGlassBackdrop, webglRenderer } from '../../packages/core/src/index';
import { GlassContextMenu } from '../../packages/core/src/components/context-menu/context-menu';
import { GlassEditMenu } from '../../packages/core/src/components/edit-menu/edit-menu';
import { GlassPopUpButton } from '../../packages/core/src/components/pop-up-button/pop-up-button';
import { GlassPullDownButton } from '../../packages/core/src/components/pull-down-button/pull-down-button';
import { getWebglSurfaceMode } from '../../packages/core/src/glass/renderer-webgl';

const api = {
  configure,
  resetConfig,
  getWebglSurfaceMode,
  defineAll: () => define(GlassConfig, GlassPullDownButton, GlassPopUpButton, GlassContextMenu, GlassEditMenu),
  /** Registers the WebGL renderer and declares a page backdrop (a canvas with a red and a blue half). */
  useWebgl: () => {
    registerRenderer(webglRenderer);
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 48;
    const context = canvas.getContext('2d')!;
    context.fillStyle = 'rgb(220, 30, 30)';
    context.fillRect(0, 0, 32, 48);
    context.fillStyle = 'rgb(30, 30, 220)';
    context.fillRect(32, 0, 32, 48);
    setGlassBackdrop(canvas);
  },
};

declare global {
  interface Window {
    glassMenuSettings: typeof api;
  }
}

window.glassMenuSettings = api;
