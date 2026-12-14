import { cssRenderer } from './renderer-css';
import { svgRenderer } from './renderer-svg';
import type { GlassAutoPicker, GlassRenderer, GlassRendererName, GlassRendererSetting } from './renderer';

/** Renderers, best first. A request steps down this list until one is registered and available. */
export const RENDERER_LADDER: readonly GlassRendererName[] = Object.freeze(['webgl', 'svg', 'css'] as GlassRendererName[]);

// Module state is created on first use: nothing is built when the module loads.
let renderers: Map<GlassRendererName, GlassRenderer> | undefined;
let probeCache: WeakMap<GlassRenderer, boolean> | undefined;
let broken: WeakSet<GlassRenderer> | undefined;
let listeners: Set<() => void> | undefined;
let autoPicker: GlassAutoPicker | null = null;

function notify(): void {
  if (!listeners) return;
  for (const listener of [...listeners]) listener();
}

/** Registers a renderer under its name (replaces the previous one). Returns a function that unregisters it. */
export function registerRenderer(renderer: GlassRenderer): () => void {
  (renderers ??= new Map()).set(renderer.name, renderer);
  notify();
  return () => {
    if (renderers?.get(renderer.name) !== renderer) return;
    renderers.delete(renderer.name);
    notify();
  };
}

/**
 * The registered renderer of that name. `css` and `svg` are built in: when none is registered under
 * that name, the built-in renderer is returned. No app code registers them (owner decision, G9).
 */
export function getRenderer(name: GlassRendererName): GlassRenderer | undefined {
  return renderers?.get(name) ?? (name === 'css' ? cssRenderer : name === 'svg' ? svgRenderer : undefined);
}

/** True when the renderer is not marked broken and its probe (run once) does not say `false`. The built-in css renderer is always available; the built-in svg renderer goes through its probe like any other. */
export function isAvailable(renderer: GlassRenderer): boolean {
  if (renderer === cssRenderer) return true;
  if (broken?.has(renderer)) return false;
  if (!renderer.probe) return true;
  probeCache ??= new WeakMap();
  let result = probeCache.get(renderer);
  if (result === undefined) {
    try {
      result = renderer.probe() !== false;
    } catch {
      result = false;
    }
    probeCache.set(renderer, result);
  }
  return result;
}

/** Logs the error and takes the renderer out of use. Surfaces step down. The built-in css renderer stays available. */
export function markBroken(renderer: GlassRenderer, error: unknown): void {
  console.error(`[glass] The "${renderer.name}" renderer failed and is not used any more.`, error);
  if (renderer === cssRenderer) return;
  (broken ??= new WeakSet()).add(renderer);
  notify();
}

/** Plug point for the `auto` setting (G11). Not public API. */
export function setAutoPicker(picker: GlassAutoPicker | null): void {
  autoPicker = picker;
  notify();
}

/** The renderer to use for a setting: the wanted one, else the next one down the ladder. Always returns one (css is the floor). */
export function chooseRenderer(wanted: GlassRendererSetting, host: Element): GlassRenderer {
  const name = wanted === 'auto' ? (autoPicker?.(host) ?? 'css') : wanted;
  const start = RENDERER_LADDER.indexOf(name);
  for (const candidate of RENDERER_LADDER.slice(start === -1 ? RENDERER_LADDER.length : start)) {
    const renderer = getRenderer(candidate);
    if (renderer && isAvailable(renderer)) return renderer;
  }
  return cssRenderer;
}

/** Test only (not exported from `index.ts`): how many renderer-change listeners are subscribed. */
export function rendererListenerCount(): number {
  return listeners?.size ?? 0;
}

/** Subscribes to registrations, breakage and picker changes. Returns a function that unsubscribes. */
export function onRendererChange(callback: () => void): () => void {
  (listeners ??= new Set()).add(callback);
  return () => {
    listeners?.delete(callback);
  };
}
