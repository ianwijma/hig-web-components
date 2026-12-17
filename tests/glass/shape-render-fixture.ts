// Bundled and loaded in real browsers by shape-render.test.ts. Test only, never part of the library.
// Drives the three renderers directly with a shaped surface: a host element with a shadow root and a `.layer`, no `glass-surface`.
import { setGlassBackdrop } from '../../packages/core/src/glass/backdrop';
import type { GlassRenderer, GlassSurfaceHandle, GlassSurfaceParams } from '../../packages/core/src/glass/renderer';
import { cssRenderer } from '../../packages/core/src/glass/renderer-css';
import { svgRenderer } from '../../packages/core/src/glass/renderer-svg';
import { getWebglSurfaceCanvas, getWebglSurfaceMode, webglRenderer } from '../../packages/core/src/glass/renderer-webgl';
import { installShapeSupport } from '../../packages/core/src/glass/shape-render';
import { getShapeSupport, setShapeSupport } from '../../packages/core/src/glass/shape-support';
import { createShape, type GlassShape, type GlassShapeRect } from '../../packages/core/src/glass/shape';
import { surfaceStyles } from '../../packages/core/src/components/surface/surface.styles';
import { metricTokenStyles } from '../../packages/core/src/tokens/metrics.generated';

const RENDERERS: Record<'css' | 'svg' | 'webgl', GlassRenderer> = { css: cssRenderer, svg: svgRenderer, webgl: webglRenderer };

type RendererName = keyof typeof RENDERERS;

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** A host with a shadow root holding the tokens, the renderer's styles and an empty `.layer`: what a surface gives its renderer. */
function makeHandle(name: RendererName, box: Box): GlassSurfaceHandle {
  const host = document.createElement('div');
  host.style.cssText = `position:absolute;left:${box.x}px;top:${box.y}px;width:${box.width}px;height:${box.height}px`;
  const root = host.attachShadow({ mode: 'open' });
  const styles = [...surfaceStyles, metricTokenStyles, RENDERERS[name].styles!];
  root.adoptedStyleSheets = styles.map((style) => style.styleSheet!);
  const layer = document.createElement('div');
  layer.className = 'layer';
  root.append(layer);
  document.body.append(host);
  return { host, layer, state: {} };
}

/** Attaches the renderer to a new handle. */
function attach(name: RendererName, box: Box): GlassSurfaceHandle {
  const handle = makeHandle(name, box);
  RENDERERS[name].attach(handle);
  return handle;
}

/** The params a surface passes: the layout size of the host and a radius, plus `extra` (`shape`, `member`, `moreContrast` ...). */
function update(name: RendererName, handle: GlassSurfaceHandle, extra: Partial<GlassSurfaceParams> = {}): void {
  const { host } = handle;
  const params = {
    width: host.offsetWidth,
    height: host.offsetHeight,
    radius: 20,
    tint: null,
    dark: false,
    dpr: window.devicePixelRatio,
    shape: null,
    member: false,
    ...extra,
  } as GlassSurfaceParams;
  RENDERERS[name].update(handle, host.getBoundingClientRect(), params);
}

function detach(name: RendererName, handle: GlassSurfaceHandle): void {
  RENDERERS[name].detach(handle);
}

/** Two 80 x 40 rounded rects in a 200 x 60 box, `gap` px apart, joined with `k`. */
function twoRects(gap: number, k: number, quality: 'rest' | 'moving' = 'rest'): GlassShape {
  const rect = (x: number): GlassShapeRect => ({ x, y: 10, w: 80, h: 40, r: 20 });
  return createShape([rect(10), rect(90 + gap)], k, quality);
}

/** Two 80 x 40 rects with small corners (r 6), `gap` px apart: the neck above and below the gap must not swell. */
function twoBoxes(gap: number, k: number): GlassShape {
  const rect = (x: number): GlassShapeRect => ({ x, y: 10, w: 80, h: 40, r: 6 });
  return createShape([rect(10), rect(90 + gap)], k);
}

/** One 80 x 40 rect: the same box as one half of `twoRects`. */
function oneRect(k: number): GlassShape {
  return createShape([{ x: 10, y: 10, w: 80, h: 40, r: 20 }], k);
}

/** `count` small rects in a row, for the cap. */
function manyRects(count: number, k: number): GlassShape {
  return createShape(
    Array.from({ length: count }, (_, index) => ({ x: 2 + index * 6, y: 10, w: 6, h: 40, r: 3 })),
    k,
  );
}

/** What the surfaces call when a setting, the platform, a theme or the system colour scheme changed. */
function refreshTokens(): void {
  getShapeSupport()?.refreshTokens();
}

/** Takes the shape support away again: a page that uses no group. */
function removeShapeSupport(): void {
  setShapeSupport(null);
}

const api = {
  installShapeSupport,
  removeShapeSupport,
  refreshTokens,
  attach,
  update,
  detach,
  twoRects,
  twoBoxes,
  oneRect,
  manyRects,
  setGlassBackdrop,
  getWebglSurfaceMode,
  getWebglSurfaceCanvas,
};

declare global {
  interface Window {
    shapeRenderTest: typeof api;
  }
}

window.shapeRenderTest = api;
