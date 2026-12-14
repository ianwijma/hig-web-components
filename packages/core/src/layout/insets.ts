import { css } from 'lit';

/** Edge insets in px. */
export interface GlassSafeArea {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Titlebar overlay area in px. All 0 means there is no overlay. */
export interface GlassTitlebarArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Insets a component has to keep clear of. */
export interface GlassInsets {
  safeArea: GlassSafeArea;
  titlebar: GlassTitlebarArea;
}

/**
 * Resolved inset properties on every glass element.
 *
 * Input hooks: an app, or a helper such as `setTitlebarInsets`, sets
 * `--glass-env-safe-area-inset-{top,right,bottom,left}` and
 * `--glass-env-titlebar-area-{x,y,width,height}` on any ancestor. Without a hook the
 * browser value (`env(safe-area-inset-*)`, `env(titlebar-area-*)`) is used, then 0px.
 */
export const insetStyles = css`
  :host {
    --glass-space-safe-area-top: var(--glass-env-safe-area-inset-top, env(safe-area-inset-top, 0px));
    --glass-space-safe-area-right: var(--glass-env-safe-area-inset-right, env(safe-area-inset-right, 0px));
    --glass-space-safe-area-bottom: var(--glass-env-safe-area-inset-bottom, env(safe-area-inset-bottom, 0px));
    --glass-space-safe-area-left: var(--glass-env-safe-area-inset-left, env(safe-area-inset-left, 0px));
    --glass-space-titlebar-x: var(--glass-env-titlebar-area-x, env(titlebar-area-x, 0px));
    --glass-space-titlebar-y: var(--glass-env-titlebar-area-y, env(titlebar-area-y, 0px));
    --glass-space-titlebar-width: var(--glass-env-titlebar-area-width, env(titlebar-area-width, 0px));
    --glass-space-titlebar-height: var(--glass-env-titlebar-area-height, env(titlebar-area-height, 0px));
  }
`;

const TITLEBAR_KEYS = ['x', 'y', 'width', 'height'] as const;

/** Parses a computed length in px. Not a number gives 0. */
function px(value: string): number {
  const n = Number.parseFloat(value);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Reads the resolved inset properties of `el` as px numbers. Not a number gives 0.
 *
 * Chromium substitutes `env()` when it computes a custom property, so `getComputedStyle`
 * already returns a length such as `0px` or `12px`. Hooks must be set in px.
 */
export function readInsets(el: Element): GlassInsets {
  const style = getComputedStyle(el);
  const read = (name: string): number => px(style.getPropertyValue(`--glass-space-${name}`));
  return {
    safeArea: {
      top: read('safe-area-top'),
      right: read('safe-area-right'),
      bottom: read('safe-area-bottom'),
      left: read('safe-area-left'),
    },
    titlebar: {
      x: read('titlebar-x'),
      y: read('titlebar-y'),
      width: read('titlebar-width'),
      height: read('titlebar-height'),
    },
  };
}

/** Sets titlebar insets (px) as input hooks. Missing keys stay as they are. */
export function setTitlebarInsets(insets: Partial<GlassTitlebarArea>, target: HTMLElement = document.documentElement): void {
  for (const key of TITLEBAR_KEYS) {
    const value = insets[key];
    if (value !== undefined) target.style.setProperty(`--glass-env-titlebar-area-${key}`, `${value}px`);
  }
}

/** Removes the titlebar hooks set by `setTitlebarInsets`. */
export function clearTitlebarInsets(target: HTMLElement = document.documentElement): void {
  for (const key of TITLEBAR_KEYS) target.style.removeProperty(`--glass-env-titlebar-area-${key}`);
}

/** Subset of the Window Controls Overlay API used here. */
interface WindowControlsOverlayLike extends EventTarget {
  visible: boolean;
}

/**
 * Calls `cb` when the titlebar overlay geometry changes (`geometrychange` of
 * `navigator.windowControlsOverlay`: Chrome PWA, Electron `titleBarOverlay`).
 * Returns the function that unsubscribes. Without the API it does nothing.
 */
export function onTitlebarGeometryChange(cb: (event: Event) => void): () => void {
  const overlay = (globalThis.navigator as Navigator & { windowControlsOverlay?: WindowControlsOverlayLike } | undefined)
    ?.windowControlsOverlay;
  if (!overlay) return () => {};
  overlay.addEventListener('geometrychange', cb);
  return () => overlay.removeEventListener('geometrychange', cb);
}
