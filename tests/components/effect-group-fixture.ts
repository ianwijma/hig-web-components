// Bundled and loaded in a real browser by effect-group.test.ts. Test only, never part of the library.
import {
  configure,
  define,
  GlassBackdrop,
  GlassButton,
  GlassConfig,
  GlassEffectGroup,
  GlassSurface,
  GlassSwitch,
  registerRenderer,
  resetConfig,
  setGlassBackdrop,
  webglRenderer,
} from '../../packages/core/src/index';
import { getEffectGroupStats, resetEffectGroupStats } from '../../packages/core/src/components/effect-group/effect-group';
import { getAutoPickHostCount, getAutoPickResult } from '../../packages/core/src/glass/auto-pick';
import { setAutoPickImporter } from '../../packages/core/src/glass/auto-pick-loader';
import { pendingFrameClients } from '../../packages/core/src/glass/frame-loop';
import { getWebglSurfaceCount, getWebglSurfaceMode } from '../../packages/core/src/glass/renderer-webgl';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassEffectGroup, GlassButton, GlassSwitch, GlassSurface, GlassConfig, GlassBackdrop),
  /** Everything but the group, so surfaces can connect before the group is defined. */
  defineMembers: () => define(GlassButton, GlassSwitch, GlassSurface, GlassConfig),
  /** The group class, to define it late (surfaces that connected before it, properties set before the upgrade). */
  defineGroup: () => define(GlassEffectGroup),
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
  /** The auto-pick helper loads in the same bundle (the default importer is a chunk). */
  useAutoPickChunk: () => setAutoPickImporter(async () => import('../../packages/core/src/glass/auto-pick')),
  pendingFrameClients,
  getWebglSurfaceCount,
  getWebglSurfaceMode,
  getAutoPickHostCount,
  getAutoPickResult,
  getEffectGroupStats,
  resetEffectGroupStats,
};

declare global {
  interface Window {
    glassGroup: typeof api;
  }
}

window.glassGroup = api;
