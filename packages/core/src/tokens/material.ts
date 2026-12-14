import { css } from 'lit';

/**
 * Glass material tokens of the regular level, as shadow DOM styles. The glass surface adopts them.
 *
 * Placeholder look: these are the regular-glass values of the prototype, until the G8b levels are
 * confirmed. Hand-written (not generated), so `src/tokens` is not scanned for hard-coded values.
 *
 * - Backdrop: `blur` and `saturate` of the lens (what is behind the glass).
 * - `tint`: the colour laid over the backdrop.
 * - Rim: `rim-width` is the specular edge width, `rim` the bright edge colour, `rim-faint` the inner ring,
 *   `rim-glow` the full inset shadow of the soft glow under the top edge.
 * - `edge`: the thin dark line at the outer edge.
 * - `shadow`: the full `box-shadow` value of the drop shadow. `light-dark()` takes colours only,
 *   so the two shadow colours are private helpers.
 */
export const materialTokenStyles = css`
  :host {
    --glass-material-blur: 8px;
    --glass-material-saturate: 1.7;
    --glass-material-tint: light-dark(rgb(255 255 255 / 0.14), rgb(24 24 28 / 0.3));
    --glass-material-rim-width: 1.5px;
    --glass-material-rim: light-dark(rgb(255 255 255 / 0.8), rgb(255 255 255 / 0.55));
    --glass-material-rim-faint: light-dark(rgb(255 255 255 / 0.22), rgb(255 255 255 / 0.15));
    --glass-material-rim-glow: inset 0 6px 8px -6px color-mix(in srgb, var(--glass-material-rim) 35%, transparent);
    --glass-material-edge: rgb(0 0 0 / 0.04);
    --_glass-material-shadow-1: light-dark(rgb(0 0 0 / 0.16), rgb(0 0 0 / 0.42));
    --_glass-material-shadow-2: light-dark(rgb(0 0 0 / 0.088), rgb(0 0 0 / 0.231));
    --glass-material-shadow: 0 10px 30px var(--_glass-material-shadow-1), 0 2px 6px var(--_glass-material-shadow-2);
  }
`;
