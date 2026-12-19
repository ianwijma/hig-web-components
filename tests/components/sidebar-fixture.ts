// Bundled and loaded in a real browser by sidebar.test.ts.
// The classes are imported from their own files: this module must define nothing by itself.
import { configure, define, resetConfig } from '../../packages/core/src/index';
import { GlassDisclosureGroup } from '../../packages/core/src/components/disclosure-group/disclosure-group';
import { GlassSidebar } from '../../packages/core/src/components/sidebar/sidebar';
import { GlassSidebarItem } from '../../packages/core/src/components/sidebar-item/sidebar-item';
import { DragAndDrop } from '../../packages/core/src/gestures/drag-drop';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassSidebar, GlassSidebarItem, GlassDisclosureGroup),
  defineSidebar: () => define(GlassSidebar),
  defineSidebarAndItems: () => define(GlassSidebar, GlassSidebarItem),
  defineGroup: () => define(GlassDisclosureGroup),
  DragAndDrop,
  GlassSidebar,
  GlassSidebarItem,
  GlassDisclosureGroup,
};

declare global {
  interface Window {
    glassSidebar: typeof api;
  }
}

window.glassSidebar = api;
