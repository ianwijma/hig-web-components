// Bundled and loaded in a real browser by skeleton.test.ts.
// The component is imported from its file: index.ts exports it in the final S41 commit (the architect's).
import { GlassSkeleton } from '../../packages/core/src/components/skeleton/skeleton';
import { configure, define, resetConfig } from '../../packages/core/src/index';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassSkeleton),
};

declare global {
  interface Window {
    glassSkeleton: typeof api;
  }
}

window.glassSkeleton = api;
