// Bundled and loaded in a real browser by icons.test.ts.
import { configure, define, GlassSvgIcon, GlassTablerIcon, resetConfig } from '../../packages/core/src/index';
import {
  tablerArrowLeft,
  tablerHome,
  tablerHomeFilled,
  tablerStar,
} from '../../packages/core/src/icons/tabler.generated';

const icons = { tablerArrowLeft, tablerHome, tablerHomeFilled, tablerStar };

const api = {
  configure,
  resetConfig,
  /** Sets `.icon` of one element to the icon with this export name. */
  setIcon: (selector: string, name: keyof typeof icons) => {
    document.querySelector<GlassTablerIcon>(selector)!.icon = icons[name];
  },
  defineAll: () => define(GlassTablerIcon, GlassSvgIcon),
  /** Sets `.icon` on every `glass-tabler-icon` that has `data-icon="<export name>"`. */
  assignIcons: () => {
    for (const el of document.querySelectorAll<GlassTablerIcon>('glass-tabler-icon[data-icon]')) {
      el.icon = icons[el.dataset.icon as keyof typeof icons];
    }
  },
};

declare global {
  interface Window {
    glassIcons: typeof api;
  }
}

window.glassIcons = api;
