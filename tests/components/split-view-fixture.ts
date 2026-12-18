// Bundled and loaded in a real browser by split-view.test.ts.
// The classes are imported from their own files: this module must define nothing by itself.
import { configure, define, resetConfig } from '../../packages/core/src/index';
import { GlassInspector } from '../../packages/core/src/components/inspector/inspector';
import { GlassSplitPane } from '../../packages/core/src/components/split-pane/split-pane';
import { GlassSplitView } from '../../packages/core/src/components/split-view/split-view';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassSplitView),
  definePane: () => define(GlassSplitPane),
  defineInspector: () => define(GlassInspector),
  GlassSplitView,
  GlassSplitPane,
  GlassInspector,
};

declare global {
  interface Window {
    glassSplit: typeof api;
  }
}

window.glassSplit = api;
