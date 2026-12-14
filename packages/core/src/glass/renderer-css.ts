import { css } from 'lit';
import { GLASS_MATERIAL_LARGE_MIN } from '../tokens/material';
import type { GlassRenderer, GlassSurfaceHandle } from './renderer';

const TINT_PROPERTY = '--_glass-tint';
const BRIGHTNESS_PROPERTY = '--_glass-brightness';

/**
 * The built-in CSS renderer and the floor of the ladder: `backdrop-filter` blur and saturate,
 * a tint, a specular rim and a soft shadow. No refraction.
 */
export const cssRenderer: GlassRenderer = {
  name: 'css',
  styles: css`
    .glass {
      box-shadow: var(--glass-material-shadow);
    }
    .glass .lens,
    .glass .rim {
      position: absolute;
      inset: 0;
      border-radius: inherit;
    }
    .glass .lens {
      background: var(--_glass-tint, var(--glass-material-tint));
      backdrop-filter: blur(var(--glass-material-blur)) saturate(var(--glass-material-saturate))
        brightness(var(--_glass-brightness, 1));
    }
    .glass.large .lens {
      background: var(--_glass-tint, var(--glass-material-tint-large));
      backdrop-filter: blur(var(--glass-material-blur-large)) saturate(var(--glass-material-saturate))
        brightness(var(--_glass-brightness, 1));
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
  `,

  probe: () => CSS.supports('backdrop-filter', 'blur(1px)'),

  attach(surface: GlassSurfaceHandle): void {
    const lens = document.createElement('div');
    lens.className = 'lens';
    const rim = document.createElement('div');
    rim.className = 'rim';
    surface.layer.classList.add('glass');
    surface.layer.append(lens, rim);
    surface.state.lens = lens;
    surface.state.rim = rim;
  },

  update(surface, rect, params): void {
    const { layer } = surface;
    if (params.tint === null) layer.style.removeProperty(TINT_PROPERTY);
    else layer.style.setProperty(TINT_PROPERTY, params.tint);
    // A number cannot sit in `light-dark()`, so the light or the dark brightness token is picked here.
    layer.style.setProperty(BRIGHTNESS_PROPERTY, `var(--glass-material-brightness-${params.dark ? 'dark' : 'light'})`);
    layer.classList.toggle('large', Math.min(rect.width, rect.height) > GLASS_MATERIAL_LARGE_MIN);
  },

  detach(surface: GlassSurfaceHandle): void {
    surface.layer.classList.remove('glass', 'large');
    surface.layer.replaceChildren();
    surface.layer.style.removeProperty(TINT_PROPERTY);
    surface.layer.style.removeProperty(BRIGHTNESS_PROPERTY);
    surface.state = {};
  },
};
