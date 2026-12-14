import { css, unsafeCSS } from 'lit';
import { GLASS_LENS_BEZEL, GLASS_LENS_MAP_MAX, GLASS_LENS_OVERSCAN, GLASS_LENS_STRENGTH } from '../tokens/material';
import { detectEngine } from './engine';
import { cssRenderer } from './renderer-css';
import type { GlassRenderer, GlassSurfaceHandle } from './renderer';

const SVG_NS = 'http://www.w3.org/2000/svg';
const FILTER_PROPERTY = '--_glass-svg-filter';
const OVERSCAN = unsafeCSS(`${GLASS_LENS_OVERSCAN}px`);

/** Counter for filter ids: every surface needs its own filter, because every surface has its own map. */
let nextFilterId = 0;

/** What the renderer keeps in `surface.state`. */
interface SvgState {
  lens?: HTMLElement;
  rim?: HTMLElement;
  svg?: SVGSVGElement;
  filter?: SVGFilterElement;
  filterId?: string;
  image?: SVGFEImageElement;
  displacement?: SVGFEDisplacementMapElement;
  canvas?: HTMLCanvasElement;
  /** Size and radius of the map that was tried last (also when it failed, so a failure is not retried every frame). */
  mapKey?: string;
}

/**
 * Draws the displacement map of a lens into the canvas and returns it as a PNG data URL, or `null`
 * when that is not possible. The map is neutral grey (no shift) in the middle and outside the shape, and
 * inside a bezel along the rounded edge a shift towards the inside that grows to the edge. Red is the
 * x shift and green the y shift; 128 is zero. The map covers the surface plus the overscan on every
 * side. Sizes are in CSS px; the canvas has one pixel per CSS px, and at most `GLASS_LENS_MAP_MAX` pixels
 * per side (a bigger surface gets a downscaled map that the filter stretches).
 */
function drawMap(canvas: HTMLCanvasElement, width: number, height: number, radius: number): string | null {
  try {
    return paintMap(canvas, width, height, radius);
  } catch {
    return null;
  }
}

function paintMap(canvas: HTMLCanvasElement, width: number, height: number, radius: number): string | null {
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
  const bezel = Math.max(1, Math.min(GLASS_LENS_BEZEL, Math.min(width, height) / 2));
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
      if (qx > 0 && qy > 0) {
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

/**
 * The built-in SVG renderer (T2, Chromium only): the CSS look, plus a displacement map that bends the
 * backdrop near the edge like a lens. `backdrop-filter: url(#id)` is only supported by Blink, so the
 * probe checks the engine first (hig/12 bug 4: `CSS.supports` says yes in engines that then draw nothing).
 *
 * Structure in the layer: `.clip > .lens` (the lens is larger than the surface by the overscan on every
 * side and clipped, so the edges and the blur read real backdrop), `.rim`, and a hidden zero size `<svg>`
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
    .glass .clip .lens {
      inset: calc(${OVERSCAN} * -1);
      border-radius: 0;
      backdrop-filter: var(${unsafeCSS(FILTER_PROPERTY)},) blur(var(--glass-material-blur))
        saturate(var(--glass-material-saturate)) brightness(var(--_glass-brightness, 1));
    }
    .glass.large .clip .lens {
      backdrop-filter: var(${unsafeCSS(FILTER_PROPERTY)},) blur(var(--glass-material-blur-large))
        saturate(var(--glass-material-saturate)) brightness(var(--_glass-brightness, 1));
    }
    .glass svg {
      position: absolute;
      width: 0;
      height: 0;
      overflow: hidden;
    }
  `,

  probe: () => detectEngine() === 'blink' && CSS.supports('backdrop-filter', 'url(#x)'),

  attach(surface: GlassSurfaceHandle): void {
    const state = surface.state as SvgState;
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
    // The map byte range is 0..255 around 128: a full range maps to `scale` px, so the largest shift is half of it.
    displacement.setAttribute('scale', String(GLASS_LENS_STRENGTH * 2));
    filter.append(image, displacement);
    svg.append(filter);

    surface.layer.classList.add('glass');
    surface.layer.append(clip, rim, svg);
    state.filterId = id;
    state.lens = lens;
    state.rim = rim;
    state.svg = svg;
    state.filter = filter;
    state.image = image;
    state.displacement = displacement;
  },

  update(surface, rect, params): void {
    cssRenderer.update(surface, rect, params);
    const state = surface.state as SvgState;
    const { filter, image, filterId } = state;
    if (!filter || !image || !filterId) return;
    const width = Math.round(rect.width);
    const height = Math.round(rect.height);
    const radius = Math.round(params.radius * 10) / 10;
    const key = `${width}|${height}|${radius}`;
    if (key === state.mapKey) return;
    state.mapKey = key;
    const canvas = (state.canvas ??= document.createElement('canvas'));
    const href = drawMap(canvas, width, height, radius);
    if (href === null) {
      // No map for this surface: it shows the plain CSS look until the next size change.
      surface.layer.style.removeProperty(FILTER_PROPERTY);
      image.removeAttribute('href');
      return;
    }
    const total = (size: number) => String(size + 2 * GLASS_LENS_OVERSCAN);
    filter.setAttribute('width', total(width));
    filter.setAttribute('height', total(height));
    image.setAttribute('width', total(width));
    image.setAttribute('height', total(height));
    image.setAttribute('href', href);
    surface.layer.style.setProperty(FILTER_PROPERTY, `url(#${filterId})`);
  },

  detach(surface: GlassSurfaceHandle): void {
    cssRenderer.detach(surface);
    surface.layer.style.removeProperty(FILTER_PROPERTY);
  },
};
