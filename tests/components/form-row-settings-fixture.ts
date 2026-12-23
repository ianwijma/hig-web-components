// Bundled and loaded in a real browser by form-row-settings.test.ts.
// The classes are imported from their own files: this module must define nothing by itself.
import { configure, define, resetConfig } from '../../packages/core/src/index';
import { GlassFormRow } from '../../packages/core/src/components/form-row/form-row';
import { GlassList } from '../../packages/core/src/components/list/list';
import { GlassListRow } from '../../packages/core/src/components/list-row/list-row';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassList, GlassListRow, GlassFormRow),
};

declare global {
  interface Window {
    glassFormRowSettings: typeof api;
  }
}

window.glassFormRowSettings = api;
