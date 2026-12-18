// Bundled and loaded in a real browser by the toolbar tests (toolbar.test.ts, bottom-toolbar.test.ts, window-toolbar.test.ts,
// toolbar-group.test.ts). The classes are imported from their own files: this module must define nothing by itself.
import { configure, define, GlassButton, GlassIconButton, GlassSeparator, GlassTextField, GlassToggleButton, resetConfig } from '../../packages/core/src/index';
import { GlassBottomToolbar } from '../../packages/core/src/components/bottom-toolbar/bottom-toolbar';
import { GlassToolbar } from '../../packages/core/src/components/toolbar/toolbar';
import { GlassToolbarGroup } from '../../packages/core/src/components/toolbar-group/toolbar-group';
import { GlassWindowToolbar } from '../../packages/core/src/components/window-toolbar/window-toolbar';
import { pendingFrameClients } from '../../packages/core/src/glass/frame-loop';
import { tablerCopy, tablerSettings, tablerShare } from '../../packages/core/src/icons/tabler.generated';

const api = {
  configure,
  resetConfig,
  /** The toolbars register the button, the icon and the menu first (G26-e); the rest is what the tests put in them. */
  defineAll: () =>
    define(GlassToolbar, GlassBottomToolbar, GlassWindowToolbar, GlassToolbarGroup, GlassButton, GlassIconButton, GlassToggleButton, GlassTextField, GlassSeparator),
  /** Sets the icon of every `glass-icon-button` that has `data-icon` (the icon is a property, not an attribute). */
  giveIcons: () => {
    const icons = { settings: tablerSettings, copy: tablerCopy, share: tablerShare } as const;
    for (const button of document.querySelectorAll<GlassIconButton>('glass-icon-button[data-icon]')) {
      button.icon = icons[button.dataset.icon as keyof typeof icons];
    }
  },
  pendingFrameClients,
};

declare global {
  interface Window {
    glassToolbar: typeof api;
  }
}

window.glassToolbar = api;
