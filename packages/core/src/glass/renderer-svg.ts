import { css, unsafeCSS } from 'lit';
import { GLASS_LENS_MAP_MAX, GLASS_LENS_OVERSCAN } from '../tokens/material';
import { detectEngine } from './engine';
import { createDimAndGlow, cssRenderer, readRefraction, updateCssLayer } from './renderer-css';
import type { GlassRenderer, GlassSurfaceHandle, GlassSurfaceTail } from './renderer';
import { getShapeSupport } from './shape-support';
import type { GlassShape } from './shape';
import { surfaceDistance } from './surface-tail';

/** The signed distance (negative inside) of a merged shape at a point in the surface's local px. */
type DistanceField = (x: number, y: number) => number;

const SVG_NS = 'http://www.w3.org/2000/svg';
const FILTER_PROPERTY = '--_glass-svg-filter';
const OVERSCAN = unsafeCSS(`${GLASS_LENS_OVERSCAN}px`);

/** Counter for filter ids: every surface needs its own filter, because every surface has its own map. */
let nextFilterId = 0;

/** How long a size must stay the same before its map is drawn (a resize drag keeps stretching the old map). */
const MAP_SETTLE_MS = 150;
/** Number of maps kept per document, most recently used. */
const MAP_CACHE_LIMIT = 16;

/** Map hrefs by `width|height|radius|depth`, shared by all surfaces. Created on first use, only holds maps that loaded. */
let mapCache: Map<string, string> | undefined;
/** Set when the document refused a `data:` image (a CSP without `img-src data:`). From then on svg surfaces show the CSS look. */
let dataMapsBlocked = false;

/** What the renderer keeps in `surface.state`. */
interface SvgState {
  /** Bumped when pending work becomes stale (new key, detach). Late timers and image loads compare it. */
  token?: number;
  timer?: ReturnType<typeof setTimeout>;
  loading?: HTMLImageElement;
  /** True when the filter is applied with a map that loaded. */
  hasMap?: boolean;
  lens?: HTMLElement;
  rim?: HTMLElement;
  svg?: SVGSVGElement;
  filter?: SVGFilterElement;
  filterId?: string;
  image?: SVGFEImageElement;
  displacement?: SVGFEDisplacementMapElement;
  canvas?: HTMLCanvasElement;
  /** The level whose refraction was read last, and its depth in px (the map bezel). */
  level?: string;
  depth?: number;
  /** The depth of the map that was tried last: a change of it is a level change, which does not wait for the settle time. */
  mapDepth?: number;
  /** Size, radius and depth of the map that was tried last (also when it failed, so a failure is not retried every frame). */
  mapKey?: string;
  /** Layout size of the map that was tried last. A map at width or height 0 is never kept while the size settles. */
  mapWidth?: number;
  mapHeight?: number;
}

/**
 * Draws the displacement map of a lens into the canvas and returns it as a PNG data URL, or `null`
 * when that is not possible. The map is neutral grey (no shift) in the middle and outside the shape, and
 * inside a bezel along the rounded edge a shift towards the inside that grows to the edge. Red is the
 * x shift and green the y shift; 128 is zero. The map covers the surface plus the overscan on every
 * side. Sizes are in CSS px; the canvas has one pixel per CSS px, and at most `GLASS_LENS_MAP_MAX` pixels
 * per side (a bigger surface gets a downscaled map that the filter stretches).
 * With a `field` (a merged group shape) the distance and the direction towards the outside come from it instead of the rounded rectangle.
 */
function drawMap(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  radius: number,
  depth: number,
  field: DistanceField | undefined,
  tail: GlassSurfaceTail | null,
): string | null {
  try {
    return paintMap(canvas, width, height, radius, depth, field, tail);
  } catch {
    return null;
  }
}

/** Half a px: the step of the numeric gradient that gives the direction towards the outside of a tailed shape. */
const GRADIENT_STEP = 0.5;

function paintMap(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  radius: number,
  depth: number,
  field: DistanceField | undefined,
  tail: GlassSurfaceTail | null,
): string | null {
  const totalX = width + 2 * GLASS_LENS_OVERSCAN;
  const totalY = height + 2 * GLASS_LENS_OVERSCAN;
  const fit = Math.min(1, GLASS_LENS_MAP_MAX / Math.max(totalX, totalY));
  const pixelsX = Math.max(1, Math.round(totalX * fit));
  const pixelsY = Math.max(1, Math.round(totalY * fit));
  // Canvas pixels per CSS px, per axis.
  const scaleX = pixelsX / totalX;
  const scaleY = pixelsY / totalY;
  canvas.width = pixelsX;
  canvas.height = pixelsY;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const image = context.createImageData(pixelsX, pixelsY);
  const data = image.data;
  // The bezel is the level's refraction depth, capped to half the shorter side.
  const bezel = Math.max(1, Math.min(depth, Math.min(width, height) / 2));
  const halfX = width / 2;
  const halfY = height / 2;
  const centreX = halfX + GLASS_LENS_OVERSCAN;
  const centreY = halfY + GLASS_LENS_OVERSCAN;
  const cornerX = halfX - radius;
  const cornerY = halfY - radius;
  for (let row = 0; row < pixelsY; row++) {
    const py = (row + 0.5) / scaleY - centreY;
    const qy = Math.abs(py) - cornerY;
    const signY = py < 0 ? -1 : 1;
    for (let column = 0; column < pixelsX; column++) {
      const px = (column + 0.5) / scaleX - centreX;
      const qx = Math.abs(px) - cornerX;
      const signX = px < 0 ? -1 : 1;
      // Signed distance to the rounded rectangle (negative inside) and the direction towards the outside.
      let distance: number;
      let outX: number;
      let outY: number;
      if (tail) {
        // A tail has no closed form for the direction: it is the normalised gradient of the distance.
        const x = px + halfX;
        const y = py + halfY;
        distance = surfaceDistance(x, y, width, height, radius, tail);
        const gradX = surfaceDistance(x + GRADIENT_STEP, y, width, height, radius, tail) - surfaceDistance(x - GRADIENT_STEP, y, width, height, radius, tail);
        const gradY = surfaceDistance(x, y + GRADIENT_STEP, width, height, radius, tail) - surfaceDistance(x, y - GRADIENT_STEP, width, height, radius, tail);
        const length = Math.hypot(gradX, gradY);
        outX = length > 1e-6 ? gradX / length : 0;
        outY = length > 1e-6 ? gradY / length : 0;
      } else if (field) {
        // The field's own local px: the surface's top-left is the origin. Its gradient is the direction towards the outside, only needed in the bezel.
        const x = px + halfX;
        const y = py + halfY;
        distance = field(x, y);
        outX = 0;
        outY = 0;
        if (distance < 0 && distance > -bezel) {
          const gradientX = field(x + 1, y) - field(x - 1, y);
          const gradientY = field(x, y + 1) - field(x, y - 1);
          const length = Math.hypot(gradientX, gradientY) || 1;
          outX = gradientX / length;
          outY = gradientY / length;
        }
      } else if (qx > 0 && qy > 0) {
        const length = Math.hypot(qx, qy);
        distance = length - radius;
        outX = (qx / length) * signX;
        outY = (qy / length) * signY;
      } else if (qx > qy) {
        distance = qx - radius;
        outX = signX;
        outY = 0;
      } else {
        distance = qy - radius;
        outX = 0;
        outY = signY;
      }
      const depth = -distance;
      let red = 128;
      let green = 128;
      if (depth >= 0 && depth < bezel) {
        // The shift is strongest at the edge and fades to nothing at the inner side of the bezel.
        const strength = (1 - depth / bezel) ** 2;
        red = 128 - Math.round(127 * strength * outX);
        green = 128 - Math.round(127 * strength * outY);
      }
      const offset = (row * pixelsX + column) * 4;
      data[offset] = red;
      data[offset + 1] = green;
      data[offset + 2] = 128;
      data[offset + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  const href = canvas.toDataURL('image/png');
  // A canvas that cannot be read back gives `data:,`.
  return href.startsWith('data:image/png') ? href : null;
}

function cancelPending(state: SvgState): void {
  state.token = (state.token ?? 0) + 1;
  if (state.timer !== undefined) clearTimeout(state.timer);
  state.timer = undefined;
  if (state.loading) {
    state.loading.onload = null;
    state.loading.onerror = null;
    state.loading = undefined;
  }
}

function setSize(state: SvgState, width: number, height: number): void {
  const total = (size: number) => String(size + 2 * GLASS_LENS_OVERSCAN);
  for (const node of [state.filter, state.image]) {
    node?.setAttribute('width', total(width));
    node?.setAttribute('height', total(height));
  }
}

function applyMap(surface: GlassSurfaceHandle, state: SvgState, width: number, height: number, href: string): void {
  setSize(state, width, height);
  state.image?.setAttribute('href', href);
  surface.layer.style.setProperty(FILTER_PROPERTY, `url(#${state.filterId})`);
  state.hasMap = true;
}

function removeMap(surface: GlassSurfaceHandle, state: SvgState): void {
  surface.layer.style.removeProperty(FILTER_PROPERTY);
  state.image?.removeAttribute('href');
  state.hasMap = false;
}

/** Draws the map for `key`, checks that the document lets it load, then applies it. */
function buildMap(
  surface: GlassSurfaceHandle,
  state: SvgState,
  key: string,
  width: number,
  height: number,
  radius: number,
  depth: number,
  shape: GlassShape | null,
  tail: GlassSurfaceTail | null,
): void {
  const canvas = (state.canvas ??= document.createElement('canvas'));
  const support = getShapeSupport();
  const href = drawMap(canvas, width, height, radius, depth, shape && support ? (x, y) => support.shapeField(shape, x, y) : undefined, tail);
  if (href === null) {
    // No map for this surface: it shows the plain CSS look until the next size change.
    removeMap(surface, state);
    return;
  }
  const token = state.token;
  const probe = new Image();
  state.loading = probe;
  probe.onload = () => {
    if (state.token !== token) return;
    state.loading = undefined;
    mapCache ??= new Map();
    mapCache.set(key, href);
    if (mapCache.size > MAP_CACHE_LIMIT) mapCache.delete(mapCache.keys().next().value as string);
    applyMap(surface, state, width, height, href);
  };
  probe.onerror = () => {
    if (state.token !== token) return;
    state.loading = undefined;
    // `data:` images are refused here (CSP `img-src` without `data:`): the filter would shift the backdrop and draw no lens.
    if (!dataMapsBlocked) {
      dataMapsBlocked = true;
      console.warn('[glass] The svg renderer needs `img-src data:` in the Content-Security-Policy. Showing the css look.');
    }
    removeMap(surface, state);
  };
  probe.src = href;
}

/**
 * The built-in SVG renderer (T2, Chromium only): the CSS look, plus a displacement map that bends the
 * backdrop near the edge like a lens. `backdrop-filter: url(#id)` is only supported by Blink, so the
 * probe checks the engine first (hig/12 bug 4: `CSS.supports` says yes in engines that then draw nothing).
 *
 * The map is a `data:` PNG, so it needs `img-src data:` when the page sets a CSP. A map is applied only after
 * it loaded; when the document refuses it, svg surfaces keep the CSS look (and warn once). The map is drawn
 * at one pixel per CSS px, so a pixel ratio change does not redraw it. The size is the layout size
 * (`params.width/height`), so press scale and scaled ancestors do not shrink it.
 *
 * Structure in the layer: `.clip > .lens` (the lens is larger than the surface by the overscan on every
 * side and clipped, so the edges and the blur read real backdrop), the `.dim` and `.glow` of the css renderer, `.rim`, and a hidden zero size `<svg>`
 * with the filter. The filter lives in the surface's own shadow root, so a surface needs no global node.
 */
export const svgRenderer: GlassRenderer = {
  name: 'svg',
  styles: css`
    ${cssRenderer.styles ?? css``}
    .glass .clip {
      position: absolute;
      inset: 0;
      border-radius: inherit;
      overflow: hidden;
    }
    /* A tail: the outline clips the lens itself (its own box starts one overscan outside the surface). A clip-path on .clip breaks the backdrop filter. */
    .glass.tailed .clip {
      border-radius: 0;
    }
    .glass.tailed .clip .lens {
      clip-path: var(--_glass-tail-lens);
    }
    .glass .clip .lens {
      inset: calc(${OVERSCAN} * -1);
      border-radius: 0;
      backdrop-filter: var(${unsafeCSS(FILTER_PROPERTY)},) blur(var(--_glass-blur))
        saturate(var(--glass-material-saturate)) brightness(var(--_glass-brightness, 1));
    }
    .glass svg:not(.outline, .tail-rim) {
      position: absolute;
      width: 0;
      height: 0;
      overflow: hidden;
    }
    /* A shaped surface: the lens clips itself with the shape's path, so .clip must not cut it (a clip ancestor makes a Backdrop Root). */
    .glass.shaped .clip {
      border-radius: 0;
      overflow: visible;
    }
  `,

  probe: () => detectEngine() === 'blink' && CSS.supports('backdrop-filter', 'url(#x)'),

  attach(surface: GlassSurfaceHandle): void {
    const state = surface.state as SvgState;
    state.token = 0;
    const id = `glass-lens-${nextFilterId++}`;
    const clip = document.createElement('div');
    clip.className = 'clip';
    const lens = document.createElement('div');
    lens.className = 'lens';
    clip.append(lens);
    const rim = document.createElement('div');
    rim.className = 'rim';

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    const filter = document.createElementNS(SVG_NS, 'filter');
    filter.id = id;
    filter.setAttribute('filterUnits', 'userSpaceOnUse');
    filter.setAttribute('primitiveUnits', 'userSpaceOnUse');
    filter.setAttribute('x', '0');
    filter.setAttribute('y', '0');
    // The displacement map holds numbers, not colours: no colour space conversion.
    filter.setAttribute('color-interpolation-filters', 'sRGB');
    const image = document.createElementNS(SVG_NS, 'feImage');
    image.setAttribute('preserveAspectRatio', 'none');
    image.setAttribute('x', '0');
    image.setAttribute('y', '0');
    image.setAttribute('result', 'map');
    const displacement = document.createElementNS(SVG_NS, 'feDisplacementMap');
    displacement.setAttribute('in', 'SourceGraphic');
    displacement.setAttribute('in2', 'map');
    displacement.setAttribute('xChannelSelector', 'R');
    displacement.setAttribute('yChannelSelector', 'G');
    // The `scale` (twice the level's refraction shift) is set in `update`, where the level is known.
    filter.append(image, displacement);
    svg.append(filter);

    surface.layer.classList.add('glass');
    const [dim, glow] = createDimAndGlow();
    surface.layer.append(clip, dim, glow, rim, svg);
    state.filterId = id;
    state.lens = lens;
    state.rim = rim;
    state.svg = svg;
    state.filter = filter;
    state.image = image;
    state.displacement = displacement;
  },

  update(surface, _rect, params): void {
    // A shaped lens is larger than the surface by the overscan, so its clip-path is moved by it.
    updateCssLayer(surface, params, GLASS_LENS_OVERSCAN);
    const state = surface.state as SvgState;
    if (!state.filter || !state.image || !state.filterId || dataMapsBlocked) return;
    // The layout size, never the on-screen rect: the filter works in the lens's own unscaled px.
    const width = Math.round(params.width);
    const height = Math.round(params.height);
    const radius = Math.round(params.radius * 10) / 10;
    // The level's refraction (D: G24a-b), read from the tokens the css renderer put on the layer. Read again only when the level changes.
    if (state.level !== params.level || state.depth === undefined) {
      const refraction = readRefraction(surface.layer);
      state.level = params.level;
      state.depth = refraction.depth;
      // The map byte range is 0..255 around 128: a full range maps to `scale` px, so the largest shift is half of it.
      state.displacement?.setAttribute('scale', String(refraction.shift * 2));
    }
    const depth = state.depth;
    // A merged shape has its own map: the key holds the shape's key.
    // Without shape support (no group on the page) the shape is ignored: the plain map.
    const shape = getShapeSupport() ? (params.shape ?? null) : null;
    // The tail is part of the key (its offset to 1 px, so a moving arrow does not redraw the map every frame). A tail wins over a shape.
    const tail = params.tail ? { ...params.tail, offset: Math.round(params.tail.offset) } : null;
    const key = tail
      ? `${width}|${height}|${radius}|${depth}|${tail.side}|${tail.offset}|${tail.width}|${tail.height}`
      : shape
        ? `${width}|${height}|${radius}|${depth}|${shape.key}`
        : `${width}|${height}|${radius}|${depth}`;
    if (key === state.mapKey) return;
    // A map made at no size (mounted hidden) is not worth keeping: it would only stretch to nothing.
    const hadSize = state.mapWidth !== undefined && state.mapWidth > 0 && state.mapHeight !== undefined && state.mapHeight > 0;
    state.mapKey = key;
    // A level change rebuilds at once (the edge width must match the level); only a size change waits for the resize to settle.
    const depthChanged = state.mapDepth !== undefined && state.mapDepth !== depth;
    state.mapDepth = depth;
    state.mapWidth = width;
    state.mapHeight = height;
    // A new key makes every pending timer and load stale.
    cancelPending(state);
    const cached = mapCache?.get(key);
    if (cached !== undefined) {
      // Known to load in this document: applied without delay.
      mapCache!.delete(key);
      mapCache!.set(key, cached);
      applyMap(surface, state, width, height, cached);
      return;
    }
    if (state.hasMap && hadSize && !depthChanged) {
      // Resizing: the old map stretches to the new size now, the new map follows when the size has settled.
      setSize(state, width, height);
      const token = state.token;
      state.timer = setTimeout(() => {
        state.timer = undefined;
        if (state.token === token) buildMap(surface, state, key, width, height, radius, depth, shape, tail);
      }, MAP_SETTLE_MS);
      return;
    }
    buildMap(surface, state, key, width, height, radius, depth, shape, tail);
  },

  detach(surface: GlassSurfaceHandle): void {
    cancelPending(surface.state as SvgState);
    cssRenderer.detach(surface);
    surface.layer.style.removeProperty(FILTER_PROPERTY);
  },
};
