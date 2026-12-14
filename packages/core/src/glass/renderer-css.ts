import { css } from 'lit';
import { applyMaterial, clearMaterial, glassRimStyles } from './material-styles';
import type { GlassRenderer, GlassSurfaceHandle } from './renderer';

/**
 * The built-in CSS renderer and the floor of the ladder: `backdrop-filter` blur and saturate,
 * a tint, a specular rim and a soft shadow. No refraction.
 */
export const cssRenderer: GlassRenderer = {
  name: 'css',
  styles: css`
    ${glassRimStyles}
    .glass .lens {
      position: absolute;
      inset: 0;
      border-radius: inherit;
      background: var(--_glass-tint, var(--glass-material-tint));
      backdrop-filter: blur(var(--glass-material-blur)) saturate(var(--glass-material-saturate))
        brightness(var(--_glass-brightness, 1));
    }
    .glass.large .lens {
      background: var(--_glass-tint, var(--glass-material-tint-large));
      backdrop-filter: blur(var(--glass-material-blur-large)) saturate(var(--glass-material-saturate))
        brightness(var(--_glass-brightness, 1));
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
    applyMaterial(surface, rect, params);
  },

  detach(surface: GlassSurfaceHandle): void {
    clearMaterial(surface);
    surface.state = {};
  },
};
