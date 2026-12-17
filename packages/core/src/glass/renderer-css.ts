import { css } from 'lit';
import { resolveSurfaceParams } from './renderer';
import type { GlassRenderer, GlassSurfaceHandle, GlassSurfaceParams, ResolvedGlassSurfaceParams } from './renderer';
import { devWarn } from '../config/dev';
import { getShapeSupport } from './shape-support';
const TINT_PROPERTY = '--_glass-tint';
const BLUR_PROPERTY = '--_glass-blur';
const DIM_PROPERTY = '--_glass-dim';
const BRIGHTNESS_PROPERTY = '--_glass-brightness';
const PRESS_X_PROPERTY = '--_glass-press-x';
const PRESS_Y_PROPERTY = '--_glass-press-y';
const REFRACT_DEPTH_PROPERTY = '--_glass-refract-depth';
const REFRACT_SHIFT_PROPERTY = '--_glass-refract-shift';
const PROPERTIES = [
  TINT_PROPERTY,
  BLUR_PROPERTY,
  DIM_PROPERTY,
  BRIGHTNESS_PROPERTY,
  PRESS_X_PROPERTY,
  PRESS_Y_PROPERTY,
  REFRACT_DEPTH_PROPERTY,
  REFRACT_SHIFT_PROPERTY,
];
const CLASSES = ['glass', 'reduced-transparency', 'more-contrast', 'pressed', 'shaped', 'member'];

/**
 * The token for the tint, blur and dim of a level in the current modes (D: G8b-a..d, Q7).
 * Both modes: the Reduce Transparency blur and the 0.97 tint. The level names only pick token names;
 * every value lives in `tokens/material.ts`.
 */
function modeTokens(params: ResolvedGlassSurfaceParams): { blur: string; tint: string; dim: string } {
  const { level, reducedTransparency, moreContrast } = params;
  let tint = `--glass-material-${level}-tint`;
  if (reducedTransparency && moreContrast) tint = `--glass-material-${level}-tint-reduced-contrast`;
  else if (reducedTransparency) tint = `--glass-material-${level}-tint-reduced`;
  else if (moreContrast) tint = `--glass-material-${level}-tint-contrast`;
  return {
    blur: reducedTransparency ? `--glass-material-${level}-blur-reduced` : `--glass-material-${level}-blur`,
    tint,
    // Reduce Transparency and Increase Contrast have no dim (the confirmed mock-up).
    dim: reducedTransparency || moreContrast ? '' : `--glass-material-${level}-dim`,
  };
}

/**
 * The refraction of the layer's level in px, read from the level tokens the css renderer put on the layer
 * (D: G24a-b). The svg and webgl renderers bend the backdrop by this much; a value that is missing reads as 0.
 */
export function readRefraction(layer: HTMLElement): { depth: number; shift: number } {
  const style = getComputedStyle(layer);
  const read = (name: string): number => {
    const value = Number.parseFloat(style.getPropertyValue(name));
    return Number.isNaN(value) ? 0 : value;
  };
  return { depth: read(REFRACT_DEPTH_PROPERTY), shift: read(REFRACT_SHIFT_PROPERTY) };
}

/**
 * The dim and the press glow, the two layers every renderer draws above its backdrop pixels and below the content
 * (D: G8b-d, Q30). The svg and webgl renderers append these same nodes, so a level and a press look the same in all three.
 * Their rules live in `cssRenderer.styles`, and `cssRenderer.update` sets the properties they read on the layer.
 */
export function createDimAndGlow(): [dim: HTMLElement, glow: HTMLElement] {
  const dim = document.createElement('div');
  dim.className = 'dim';
  const glow = document.createElement('div');
  glow.className = 'glow';
  return [dim, glow];
}

/** True once the missing shape support was warned about. */
let warnedNoSupport = false;

/**
 * Hands the shaped and member modes of a surface (S01) to the installed shape support, shared by the three renderers. Does nothing,
 * and costs two class reads, for a surface that has no `shape`, is no `member` and was neither before. Without support
 * (`installShapeSupport()` was never called) the surface stays plain and a dev warning says so once.
 */
function applyShape(surface: GlassSurfaceHandle, params: ResolvedGlassSurfaceParams, lensOffset: number): void {
  const { layer } = surface;
  if (!params.shape && !params.member && !layer.classList.contains('shaped') && !layer.classList.contains('member')) return;
  const support = getShapeSupport();
  if (support) support.applyShape(surface, params, lensOffset);
  else if (!warnedNoSupport) {
    warnedNoSupport = true;
    devWarn('A glass surface got a shape or is a group member, but no shape support is installed. Drawing it plain.');
  }
}

/**
 * Sets the custom properties and classes of the css look on the layer. The css renderer's `update`, and the first step of the
 * svg and webgl renderers' own. `lensOffset` is for a shaped lens that is larger than the surface (see `applyShape`).
 */
export function updateCssLayer(surface: GlassSurfaceHandle, input: GlassSurfaceParams, lensOffset = 0): void {
  const { layer } = surface;
  const params = resolveSurfaceParams(input);
  const tokens = modeTokens(params);
  layer.style.setProperty(BLUR_PROPERTY, `var(${tokens.blur})`);
  layer.style.setProperty(REFRACT_DEPTH_PROPERTY, `var(--glass-material-${params.level}-refract-depth)`);
  layer.style.setProperty(REFRACT_SHIFT_PROPERTY, `var(--glass-material-${params.level}-refract-shift)`);
  if (tokens.dim) layer.style.setProperty(DIM_PROPERTY, `var(${tokens.dim})`);
  else layer.style.removeProperty(DIM_PROPERTY);
  // A custom tint replaces the level tint. Under Reduce Transparency or Increase Contrast it is drawn over the mode tint, so the surface stays near-solid.
  const base = `var(${tokens.tint})`;
  if (params.tint === null) layer.style.setProperty(TINT_PROPERTY, base);
  else if (params.reducedTransparency || params.moreContrast) {
    layer.style.setProperty(TINT_PROPERTY, `linear-gradient(${params.tint}, ${params.tint}), ${base}`);
  } else layer.style.setProperty(TINT_PROPERTY, params.tint);
  // A number cannot sit in `light-dark()`, so the light or the dark brightness token is picked here.
  layer.style.setProperty(BRIGHTNESS_PROPERTY, `var(--glass-material-brightness-${params.dark ? 'dark' : 'light'})`);
  if (params.press) {
    layer.style.setProperty(PRESS_X_PROPERTY, `${params.press.x}px`);
    layer.style.setProperty(PRESS_Y_PROPERTY, `${params.press.y}px`);
  }
  layer.classList.toggle('pressed', params.press !== null);
  layer.classList.toggle('reduced-transparency', params.reducedTransparency);
  layer.classList.toggle('more-contrast', params.moreContrast);
  applyShape(surface, params, lensOffset);
}

/**
 * The built-in CSS renderer and the floor of the ladder: `backdrop-filter` blur and saturate,
 * a tint, an optional dim, a specular rim, a press glow and a soft shadow. No refraction.
 * The five levels and the Reduce Transparency and Increase Contrast modes only change custom
 * properties and classes on the layer, so nothing is rebuilt.
 */
export const cssRenderer: GlassRenderer = {
  name: 'css',
  styles: css`
    .glass {
      box-shadow: var(--glass-material-shadow);
    }
    .glass .lens,
    .glass .dim,
    .glass .glow,
    .glass .rim {
      position: absolute;
      inset: 0;
      border-radius: inherit;
    }
    .glass .lens {
      background: var(--_glass-tint);
      backdrop-filter: blur(var(--_glass-blur)) saturate(var(--glass-material-saturate))
        brightness(var(--_glass-brightness, 1));
    }
    .glass .dim {
      background: var(--_glass-dim, transparent);
    }
    .glass .glow {
      background: radial-gradient(
        circle farthest-corner at var(--_glass-press-x, 50%) var(--_glass-press-y, 50%),
        color-mix(in srgb, var(--glass-material-rim) 70%, transparent) 0%,
        transparent 70%
      );
      /* Driven by the surface's motion controller (press), so motion, motion-press and Reduce Motion apply. */
      opacity: var(--glass-press-glow, 0);
    }
    .glass .rim {
      box-shadow:
        inset 0 0 0 var(--glass-width-separator) var(--glass-material-rim-faint),
        inset var(--glass-material-rim-width) var(--glass-material-rim-width) var(--glass-width-separator)
          calc(var(--glass-width-separator) * -1) var(--glass-material-rim),
        inset calc(var(--glass-material-rim-width) * -1) calc(var(--glass-material-rim-width) * -1)
          var(--glass-width-separator) calc(var(--glass-width-separator) * -1)
          color-mix(in srgb, var(--glass-material-rim) 70%, transparent),
        var(--glass-material-rim-glow),
        inset 0 0 0 var(--glass-width-separator) var(--glass-material-edge);
    }
    /* A shaped surface (a merged group shape): the clip-path on lens, dim and glow is the outline, so no corner radius. The outline svg draws the rim and shadow. */
    .glass.shaped {
      box-shadow: none;
    }
    .glass.shaped .lens,
    .glass.shaped .dim,
    .glass.shaped .glow {
      border-radius: 0;
    }
    .glass.shaped .rim {
      display: none;
    }
    /* A member of a group draws its press glow only: the group's shape draws the glass. */
    .glass.member {
      box-shadow: none;
    }
    .glass.member .lens,
    .glass.member .dim,
    .glass.member .rim {
      display: none;
    }
    .glass .rim::before {
      content: '';
      position: absolute;
      inset: 0;
      border-radius: inherit;
      padding: var(--glass-material-rim-width);
      background: linear-gradient(
        135deg,
        var(--glass-material-rim) 0%,
        transparent 32%,
        transparent 62%,
        color-mix(in srgb, var(--glass-material-rim) 80%, transparent) 100%
      );
      mask:
        linear-gradient(black 0 0) content-box exclude,
        linear-gradient(black 0 0);
    }
    .glass.more-contrast {
      box-shadow: none;
    }
    /* A real border, not a box-shadow: forced colours removes shadows but keeps borders. The rim is absolute and border-box, so the border takes no layout space. */
    .glass.more-contrast .rim {
      box-shadow: none;
      box-sizing: border-box;
      border: var(--glass-material-contrast-border-width) solid var(--glass-material-contrast-border);
    }
    @media (forced-colors: active) {
      .glass.more-contrast .rim {
        border-color: CanvasText;
      }
    }
    .glass.more-contrast .rim::before {
      display: none;
    }
  `,

  probe: () => CSS.supports('backdrop-filter', 'blur(1px)'),

  attach(surface: GlassSurfaceHandle): void {
    const lens = document.createElement('div');
    lens.className = 'lens';
    const [dim, glow] = createDimAndGlow();
    const rim = document.createElement('div');
    rim.className = 'rim';
    surface.layer.classList.add('glass');
    surface.layer.append(lens, dim, glow, rim);
    surface.state.lens = lens;
    surface.state.rim = rim;
  },

  update(surface, _rect, input): void {
    updateCssLayer(surface, input);
  },

  detach(surface: GlassSurfaceHandle): void {
    surface.layer.classList.remove(...CLASSES);
    surface.layer.replaceChildren();
    for (const property of PROPERTIES) surface.layer.style.removeProperty(property);
    surface.state = {};
  },
};
