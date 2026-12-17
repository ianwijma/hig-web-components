// Bundled and loaded in a real browser by tooltip.test.ts.
import { configure, resetConfig } from '../../packages/core/src/config/store';
import { define } from '../../packages/core/src/define';
import { GlassButton } from '../../packages/core/src/components/button/button';
import { GlassTooltip } from '../../packages/core/src/components/tooltip/tooltip';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassButton, GlassTooltip),
};

declare global {
  interface Window {
    glassTooltip: typeof api;
  }
}

window.glassTooltip = api;
