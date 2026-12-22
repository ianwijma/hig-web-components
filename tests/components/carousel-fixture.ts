// Bundled and loaded in a real browser by carousel.test.ts.
// The class is imported from its own file: this module must define nothing by itself.
import { configure, define, resetConfig } from '../../packages/core/src/index';
import { GlassCarousel } from '../../packages/core/src/components/carousel/carousel';

const api = {
  configure,
  resetConfig,
  defineCarousel: () => define(GlassCarousel),
  GlassCarousel,
};

declare global {
  interface Window {
    glassCarousel: typeof api;
  }
}

window.glassCarousel = api;
