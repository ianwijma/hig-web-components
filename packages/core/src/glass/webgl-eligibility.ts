// Whether a surface could really be drawn with WebGL now: the one rule the WebGL renderer and the auto-pick helper share,
// so they cannot drift apart. No state of its own; failures that happened at upload time stay in the renderer.
import { resolveSetting } from '../config/resolve';
import { backdropSize, findBackdrop, isGradient, type BackdropEntry } from './backdrop';

/** Where a surface takes its texture from: the source the scope declared, or the live DOM of the scope (html-in-canvas). */
export type SourceKind = 'declared' | 'html';

/** The source kind the `webglBackdrop` setting asks for on this host, or `null` for `none`. */
export function sourceKindOf(host: Element): SourceKind | null {
  const level = resolveSetting(host, 'webglBackdrop');
  if (level === 'declared') return 'declared';
  if (level === 'html-in-canvas') return 'html';
  return null;
}

/**
 * Whether the scope has something WebGL can make a texture of right now (D: hig/09: otherwise the surface uses CSS):
 * the source is declared AND ready (an image or video has loaded and has a size), or the html layer has a snapshot.
 * `htmlSupported` is whether the browser has html-in-canvas.
 */
export function backdropUsable(entry: BackdropEntry, kind: SourceKind, htmlSupported: boolean): boolean {
  if (kind === 'html') return htmlSupported && !!entry.html?.image;
  const source = entry.source;
  if (!source || entry.unavailable) return false;
  return isGradient(source) || backdropSize(source) !== null;
}

/** How far outside the viewport a surface still counts as in view (a share of the viewport). The renderer's observer margin is this too. */
export const IN_VIEW_MARGIN = 0.25;

/** A box in viewport coordinates. */
interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * A surface that is not over its scope's box has nothing to refract: CSS, never wrong pixels. `target` is the scope's
 * box, or `null` for the page default (the viewport: a surface in view is as good as over it, its texture is clamped at the edge).
 */
export function overTargetBox(rect: { left: number; right: number; top: number; bottom: number }, target: Box | null): boolean {
  if (!target) return true;
  return rect.right > target.x && rect.left < target.x + target.width && rect.bottom > target.y && rect.top < target.y + target.height;
}

/**
 * Whether the WebGL renderer would count this surface as in view and over its target: the same facts its observer and
 * `overTargetBox` use. A surface that is not rendered (`display: none`, zero size) is never in view (the observer reports
 * it as not intersecting), and one outside its scope's box goes to CSS. Such surfaces take no slot and are not waited for.
 */
export function inWebglView(host: Element): boolean {
  if (!host.isConnected || host.getClientRects().length === 0) return false;
  const rect = host.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  const width = globalThis.innerWidth;
  const height = globalThis.innerHeight;
  const marginX = width * IN_VIEW_MARGIN;
  const marginY = height * IN_VIEW_MARGIN;
  if (!(rect.right >= -marginX && rect.left <= width + marginX && rect.bottom >= -marginY && rect.top <= height + marginY)) return false;
  const element = findBackdrop(host)?.element;
  return overTargetBox(rect, element ? element.getBoundingClientRect() : null);
}

// Set by the WebGL renderer while it holds surfaces; nothing is built when the module loads.
let modeProbe: ((host: Element) => string | undefined) | undefined;

/** The WebGL renderer tells how it draws a surface right now (`gl`, `css`, `paused`). Returns a function that takes the probe away. */
export function setWebglModeProbe(probe: (host: Element) => string | undefined): () => void {
  modeProbe = probe;
  return () => {
    if (modeProbe === probe) modeProbe = undefined;
  };
}

/** True when the WebGL renderer holds the surface but parked it on CSS (no slot, no ready backdrop, a lost context). */
export function webglParkedOnCss(host: Element): boolean {
  return modeProbe?.(host) === 'css';
}

/** Whether a host has a backdrop WebGL could draw now, by the `webglBackdrop` setting. Cap and view are not looked at. */
export function hostCoverable(host: Element, htmlSupported: () => boolean): boolean {
  const kind = sourceKindOf(host);
  if (!kind) return false;
  const entry = findBackdrop(host);
  return !!entry && backdropUsable(entry, kind, kind === 'html' && htmlSupported());
}
