// Bundled and loaded in a real browser by list.test.ts.
// The classes are imported from their own files: this module must define nothing by itself.
import { configure, define, resetConfig } from '../../packages/core/src/index';
import { GlassList } from '../../packages/core/src/components/list/list';
import { GlassListRow } from '../../packages/core/src/components/list-row/list-row';
import { GlassListSection } from '../../packages/core/src/components/list-section/list-section';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassList, GlassListSection, GlassListRow),
  defineList: () => define(GlassList),
  defineRow: () => define(GlassListRow),
  defineSection: () => define(GlassListSection),
  GlassList,
  GlassListRow,
  GlassListSection,
};

declare global {
  interface Window {
    glassList: typeof api;
  }
}

window.glassList = api;
