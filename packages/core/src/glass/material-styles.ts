import { css } from 'lit';
import { GLASS_MATERIAL_LARGE_MIN } from '../tokens/material';
import type { GlassSurfaceHandle, GlassSurfaceParams } from './renderer';

const TINT_PROPERTY = '--_glass-tint';
const BRIGHTNESS_PROPERTY = '--_glass-brightness';

/** Shadow and rim of the glass: the same in every renderer that draws a lens and a rim. */
export const glassRimStyles = css`
  .glass {
    box-shadow: var(--glass-material-shadow);
  }
  .glass .rim {
    position: absolute;
    inset: 0;
    border-radius: inherit;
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
`;

/** Puts the tint, the brightness and the large class on the layer. Writes only, no layout reads. */
export function applyMaterial(surface: GlassSurfaceHandle, rect: DOMRectReadOnly, params: GlassSurfaceParams): void {
  const { layer } = surface;
  if (params.tint === null) layer.style.removeProperty(TINT_PROPERTY);
  else layer.style.setProperty(TINT_PROPERTY, params.tint);
  // A number cannot sit in `light-dark()`, so the light or the dark brightness token is picked here.
  layer.style.setProperty(BRIGHTNESS_PROPERTY, `var(--glass-material-brightness-${params.dark ? 'dark' : 'light'})`);
  layer.classList.toggle('large', Math.min(rect.width, rect.height) > GLASS_MATERIAL_LARGE_MIN);
}

/** Takes back what {@link applyMaterial} and the renderers' `attach` put on the layer. */
export function clearMaterial(surface: GlassSurfaceHandle): void {
  surface.layer.classList.remove('glass', 'large');
  surface.layer.replaceChildren();
  surface.layer.style.removeProperty(TINT_PROPERTY);
  surface.layer.style.removeProperty(BRIGHTNESS_PROPERTY);
}
