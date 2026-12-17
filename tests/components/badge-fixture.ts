// Bundled and loaded in a real browser by badge.test.ts.
import { GlassBadge } from '../../packages/core/src/components/badge/badge';
import { GlassButton } from '../../packages/core/src/components/button/button';
import { GlassConfig } from '../../packages/core/src/components/config/config';
import { configure, define, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  /** The badge class, to define it late (properties set before the upgrade). */
  defineBadge: () => define(GlassBadge),
  defineAll: () => define(GlassBadge, GlassButton, GlassConfig),
};

declare global {
  interface Window {
    glassBadge: typeof api;
  }
}

window.glassBadge = api;
