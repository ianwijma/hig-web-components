// Bundled and loaded in a real browser by svg-icon.test.ts.
import { configure, define, GlassConfig, GlassSvgIcon, GlassTablerIcon, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassSvgIcon, GlassTablerIcon, GlassConfig),
};

declare global {
  interface Window {
    glassSvgIcon: typeof api;
  }
}

window.glassSvgIcon = api;
