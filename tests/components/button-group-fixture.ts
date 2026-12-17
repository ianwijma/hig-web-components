// Bundled and loaded in a real browser by button-group.test.ts. Test only, never part of the library.
import {
  configure,
  define,
  GlassButton,
  GlassButtonGroup,
  GlassIconButton,
  GlassSpinner,
  GlassSurface,
  GlassTablerIcon,
  resetConfig,
} from '../../packages/core/src/index';
import { tablerSettings } from '../../packages/core/src/icons/tabler.generated';
import { pendingFrameClients } from '../../packages/core/src/glass/frame-loop';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassButtonGroup, GlassButton, GlassIconButton, GlassSurface, GlassSpinner, GlassTablerIcon),
  /** Sets the settings icon on every `glass-icon-button` (the icon is a property, not an attribute). */
  giveIcons: () => {
    for (const button of document.querySelectorAll<GlassIconButton>('glass-icon-button')) button.icon = tablerSettings;
  },
  pendingFrameClients,
};

declare global {
  interface Window {
    glassButtonGroup: typeof api;
  }
}

window.glassButtonGroup = api;
