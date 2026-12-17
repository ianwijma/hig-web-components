// Bundled and loaded in real browsers by auto-pick.browser.test.ts. Test only, never part of the library.
import { GlassBackdrop, GlassEffectGroup, GlassSurface, configure, define, registerRenderer, resetConfig, setGlassBackdrop, webglRenderer } from '../../packages/core/src/index';
import { getWebglSurfaceMode } from '../../packages/core/src/glass/renderer-webgl';
import { getAutoPickHostCount, getAutoPickResult } from '../../packages/core/src/glass/auto-pick';
import { getInView, getInViewStats } from '../../packages/core/src/glass/in-view';
import { setAutoPickImporter } from '../../packages/core/src/glass/auto-pick-loader';
import type { GlassRendererName } from '../../packages/core/src/glass/renderer';
import { createFakeRenderer } from './fake-renderer';

/**
 * A fake renderer that draws every frame and spends `window.__busy[name]` ms in each update (a slow renderer).
 * `window.__busyQueue[name]` is spent first, one entry per update (for single stalls).
 */
function registerBusyRenderer(name: GlassRendererName): void {
  const fake = createFakeRenderer(name, true);
  const update = fake.update.bind(fake);
  fake.update = (surface, rect, params) => {
    update(surface, rect, params);
    const until = performance.now() + (window.__busyQueue[name]?.shift() ?? window.__busy[name] ?? 0);
    while (performance.now() < until) {
      // Busy wait on purpose: it makes the frame slow.
    }
  };
  registerRenderer(fake);
}

/** The real WebGL renderer (needs a WebGL 2 context: the tests launch Chromium with SwiftShader). */
function registerRealWebgl(): void {
  registerRenderer(webglRenderer);
}

/** The helper chunk "downloads" only after `window.__releaseChunk()`; the test can turn the setting off meanwhile. */
function deferChunk(): void {
  const gate = new Promise<void>((resolve) => {
    window.__releaseChunk = resolve;
  });
  setAutoPickImporter(async () => {
    await gate;
    return import('../../packages/core/src/glass/auto-pick');
  });
}

/** The helper chunk fails to download. */
function failChunk(): void {
  setAutoPickImporter(() => Promise.reject(new Error('chunk offline')));
}

const api = {
  define: () => define(GlassBackdrop, GlassSurface),
  /** The group class, defined on its own: surfaces that connected before it are adopted (a late group). */
  defineGroup: () => define(GlassEffectGroup),
  configure,
  resetConfig,
  setGlassBackdrop,
  getAutoPickResult,
  getAutoPickHostCount,
  setAutoPickImporter,
  deferChunk,
  failChunk,
  registerBusyRenderer,
  registerRealWebgl,
  webglMode: (id: string) => getWebglSurfaceMode(document.getElementById(id)!),
  inView: (id: string) => getInView(document.getElementById(id)!),
  inViewStats: getInViewStats,
};

declare global {
  interface Window {
    glassAutoPick: typeof api;
    /** Milliseconds each fake renderer burns in an update, by name. */
    __busy: Partial<Record<GlassRendererName, number>>;
    /** Milliseconds to burn in the next updates, by name, one entry per update. */
    __busyQueue: Partial<Record<GlassRendererName, number[]>>;
    __releaseChunk: () => void;
  }
}

window.__busy = {};
window.__busyQueue = {};
window.glassAutoPick = api;
