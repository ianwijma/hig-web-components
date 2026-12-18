// Bundled and loaded in a real browser by inline-tip.test.ts.
import { configure, resetConfig } from '../../packages/core/src/config/store';
import { define } from '../../packages/core/src/define';
import { GlassButton } from '../../packages/core/src/components/button/button';
import { GlassInlineTip } from '../../packages/core/src/components/inline-tip/inline-tip';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassInlineTip, GlassButton),
};

declare global {
  interface Window {
    glassInlineTip: typeof api;
  }
}

window.glassInlineTip = api;
