// html-in-canvas (D: G10-e), as documented when this was written. Sources:
// https://developer.chrome.com/blog/html-in-canvas , https://github.com/WICG/html-in-canvas ,
// https://developer.chrome.com/docs/web-platform/html-in-canvas/concepts.md.txt and .../webgl.md.txt
// - Opt in: `<canvas content="drawable">` lays out its children; each child to draw carries the `drawable` attribute.
// - The canvas fires `paint` (CanvasPaintEvent) when a drawable child changed; `canvas.requestPaint()` asks for one.
// - `canvas.captureElementImage(element)` gives an ElementImage snapshot; in WebGL it is uploaded with
//   `gl.texElementSubImage2D(target, level, xoffset, yoffset, elementOrImage)` into storage made with `gl.texImage2D(..., null)`.
// - Size: `canvas.getElementImageDefaultSize(elementOrImage)` (canvas grid pixels, use `Math.ceil`).
// - `ctx.drawElementImage(element, x, y, w, h)` shows the element on the canvas (the page sees it).
// - Detect: set `content="drawable"` on a canvas and read `canvas.content` back. Missing support means CSS (never wrong pixels).
// The surfaces are drawn with the shared offscreen GL context, so the snapshot is taken on the `<glass-backdrop>` canvas and
// handed over as an ElementImage. A browser that refuses that upload throws; the renderer then treats the scope as unavailable.
import type { GlassHtmlBackdropLayer } from './backdrop';

interface Size {
  width: number;
  height: number;
}

interface HtmlCanvas extends HTMLCanvasElement {
  captureElementImage(element: Element): unknown;
  getElementImageDefaultSize(source: unknown): Size;
  requestPaint(): void;
}

interface HtmlGl extends WebGL2RenderingContext {
  texElementSubImage2D(target: number, level: number, xoffset: number, yoffset: number, source: unknown): void;
}

/** True when this browser lays out and captures canvas children (the feature test of the Chrome documentation). */
export function supportsHtmlInCanvas(): boolean {
  if (typeof document === 'undefined') return false;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('content', 'drawable');
  const candidate = canvas as Partial<HtmlCanvas> & { content?: string };
  // `<glass-backdrop>` shows the snapshot with `drawElementImage`, so a partial API is no API.
  const hasDraw = typeof CanvasRenderingContext2D !== 'undefined' && 'drawElementImage' in CanvasRenderingContext2D.prototype;
  return (
    hasDraw &&
    candidate.content === 'drawable' &&
    typeof candidate.captureElementImage === 'function' &&
    typeof candidate.getElementImageDefaultSize === 'function'
  );
}

/** Takes a snapshot of the layer's element. `null` when the browser cannot. */
export function captureLayer(layer: GlassHtmlBackdropLayer): unknown {
  try {
    return (layer.canvas as HtmlCanvas).captureElementImage(layer.element);
  } catch {
    return null;
  }
}

/** Asks for a `paint` event (a no-op where the method is missing). */
export function requestLayerPaint(canvas: HTMLCanvasElement): void {
  (canvas as Partial<HtmlCanvas>).requestPaint?.();
}

/**
 * Uploads the layer's snapshot into the texture bound to TEXTURE_2D. Storage is made again when the size changed.
 * Returns the size of the texture, or throws when the browser cannot upload it.
 */
export function uploadLayer(gl: WebGL2RenderingContext, layer: GlassHtmlBackdropLayer, allocated: Size): Size {
  const html = gl as HtmlGl;
  if (typeof html.texElementSubImage2D !== 'function') throw new Error('texElementSubImage2D is not available.');
  const natural = (layer.canvas as HtmlCanvas).getElementImageDefaultSize(layer.image);
  const size = { width: Math.max(1, Math.ceil(natural.width)), height: Math.max(1, Math.ceil(natural.height)) };
  if (size.width !== allocated.width || size.height !== allocated.height) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size.width, size.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  }
  html.texElementSubImage2D(gl.TEXTURE_2D, 0, 0, 0, layer.image);
  return size;
}
