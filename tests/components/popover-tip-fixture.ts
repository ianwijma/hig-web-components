// Bundled and loaded in a real browser by popover-tip.test.ts.
import { configure, resetConfig } from '../../packages/core/src/config/store';
import { define } from '../../packages/core/src/define';
import { GlassButton } from '../../packages/core/src/components/button/button';
import { GlassPopoverTip } from '../../packages/core/src/components/popover-tip/popover-tip';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassPopoverTip, GlassButton),
};

declare global {
  interface Window {
    glassPopoverTip: typeof api;
  }
}

window.glassPopoverTip = api;
