// Bundled and loaded in real browsers by auto-pick.browser.test.ts. Test only, never part of the library.
import { GlassBackdrop, GlassSurface, configure, define, registerRenderer, resetConfig, setGlassBackdrop } from '../../packages/core/src/index';
import { getAutoPickResult } from '../../packages/core/src/glass/auto-pick';
import type { GlassRendererName } from '../../packages/core/src/glass/renderer';
import { createFakeRenderer } from './fake-renderer';

/** A fake renderer that draws every frame and spends `window.__busy[name]` ms in each update (a slow renderer). */
function registerBusyRenderer(name: GlassRendererName): void {
  const fake = createFakeRenderer(name, true);
  const update = fake.update.bind(fake);
  fake.update = (surface, rect, params) => {
    update(surface, rect, params);
    const until = performance.now() + (window.__busy[name] ?? 0);
    while (performance.now() < until) {
      // Busy wait on purpose: it makes the frame slow.
    }
  };
  registerRenderer(fake);
}

const api = {
  define: () => define(GlassBackdrop, GlassSurface),
  configure,
  resetConfig,
  setGlassBackdrop,
  getAutoPickResult,
  registerBusyRenderer,
};

declare global {
  interface Window {
    glassAutoPick: typeof api;
    /** Milliseconds each fake renderer burns in an update, by name. */
    __busy: Partial<Record<GlassRendererName, number>>;
  }
}

window.__busy = {};
window.glassAutoPick = api;
