// Bundled and loaded in a real browser by swipe-actions.test.ts.
// The classes are imported from their own files: this module must define nothing by itself.
import { configure, define, resetConfig } from '../../packages/core/src/index';
import { GlassAvatar } from '../../packages/core/src/components/avatar/avatar';
import { GlassBadge } from '../../packages/core/src/components/badge/badge';
import { GlassTablerIcon } from '../../packages/core/src/components/tabler-icon/tabler-icon';
import { GlassList } from '../../packages/core/src/components/list/list';
import { GlassListRow } from '../../packages/core/src/components/list-row/list-row';
import { GlassListSection } from '../../packages/core/src/components/list-section/list-section';
import { GlassSidebar } from '../../packages/core/src/components/sidebar/sidebar';
import { GlassSidebarItem } from '../../packages/core/src/components/sidebar-item/sidebar-item';
import { GlassSwipeActions } from '../../packages/core/src/components/swipe-actions/swipe-actions';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassList, GlassListSection, GlassListRow, GlassSwipeActions),
  /** The elements whose name text lives in a property: defined only by the test that names a row by them. */
  defineNamed: () => define(GlassAvatar, GlassBadge, GlassTablerIcon),
  /** Only the swipe actions (and its buttons): the row is defined later, by `defineRows`. */
  defineSwipe: () => define(GlassSwipeActions),
  defineRows: () => define(GlassList, GlassListSection, GlassListRow),
  defineSidebar: () => define(GlassSidebar, GlassSidebarItem, GlassSwipeActions),
  GlassSwipeActions,
};

declare global {
  interface Window {
    glassSwipe: typeof api;
  }
}

window.glassSwipe = api;
