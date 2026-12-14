import { unsafeCSS, type CSSResult } from 'lit';
import { concentricRadius } from './metrics';

/**
 * Concentric corner radius for use inside a Lit `css` template: the inner radius is the
 * outer radius minus the padding between them, never below 0.
 *
 * ```ts
 * css`.inner { border-radius: ${concentric('var(--glass-radius-menu)', 'var(--glass-space-menu-block)')}; }`
 * ```
 *
 * Both arguments are CSS lengths written by the component author (tokens), never user input.
 * Pure: no side effects.
 */
export function concentric(outer: string, padding: string): CSSResult {
  return unsafeCSS(concentricRadius(outer, padding));
}
