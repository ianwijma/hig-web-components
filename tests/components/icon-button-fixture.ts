// Bundled and loaded in a real browser by icon-button.test.ts.
import {
  GlassButtonGroup,
  configure,
  define,
  GlassIconButton,
  GlassSpinner,
  GlassSurface,
  GlassTablerIcon,
  resetConfig,
} from '../../packages/core/src/index';
import { tablerSettings } from '../../packages/core/src/icons/tabler.generated';

const api = {
  configure,
  resetConfig,
  defineAll: () => define(GlassIconButton, GlassSurface, GlassSpinner, GlassTablerIcon, GlassButtonGroup),
  /** Sets the settings icon on every `glass-icon-button` marked `data-icon` (the icon is a property, not an attribute). */
  giveIcons: () => {
    for (const button of document.querySelectorAll<GlassIconButton>('glass-icon-button[data-icon]')) button.icon = tablerSettings;
    for (const icon of document.querySelectorAll<GlassTablerIcon>('glass-tabler-icon')) icon.icon = tablerSettings;
  },
};

declare global {
  interface Window {
    glassIconButton: typeof api;
  }
}

window.glassIconButton = api;
