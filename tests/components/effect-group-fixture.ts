// Bundled and loaded in a real browser by effect-group.test.ts. Test only, never part of the library.
import {
  configure,
  define,
  GlassBackdrop,
  GlassButton,
  GlassConfig,
  GlassEffectGroup,
  GlassSurface,
  GlassSwitch,
  registerRenderer,
  resetConfig,
  setGlassBackdrop,
  webglRenderer,
} from '../../packages/core/src/index';
import { getEffectGroupStats, resetEffectGroupStats } from '../../packages/core/src/components/effect-group/effect-group';
import { getAutoPickHostCount, getAutoPickResult } from '../../packages/core/src/glass/auto-pick';
import { setAutoPickImporter } from '../../packages/core/src/glass/auto-pick-loader';
import { pendingFrameClients } from '../../packages/core/src/glass/frame-loop';
import { GROUP_DRAWN } from '../../packages/core/src/glass/group-link';
import { shapeField } from '../../packages/core/src/glass/shape';
import { getWebglSurfaceCount, getWebglSurfaceMode } from '../../packages/core/src/glass/renderer-webgl';

/** A component that renders a group around its own `<slot>`, like a toolbar: the members are in its light DOM. `slot="out"` goes outside the group. */
class SlotHostTest extends HTMLElement {
  static tagName = 'slot-host-test';

  constructor() {
    super();
    this.attachShadow({ mode: 'open' }).innerHTML =
      '<glass-effect-group id="sg" style="display:flex; gap:8px; padding:20px; inline-size:max-content"><slot></slot></glass-effect-group><div id="outside"><slot name="out"></slot></div>';
  }
}

/** A component with a plain `<slot>` in a wrapper: a member in its light DOM is a nested slot of the group above it. */
class SlotWrapTest extends HTMLElement {
  static tagName = 'slot-wrap-test';

  constructor() {
    super();
    this.attachShadow({ mode: 'open' }).innerHTML = '<div class="wrap" style="display:flex; gap:8px"><slot></slot></div>';
  }
}

/**
 * A component that renders a `slot-host-test` around its own `<slot>` and one more glass button (`bp`, in the light DOM of the inner host).
 * Its own light DOM reaches the group through two slots, and the light DOM of this host is watched apart from the inner host's.
 */
class SlotNestTest extends HTMLElement {
  static tagName = 'slot-nest-test';

  constructor() {
    super();
    this.attachShadow({ mode: 'open' }).innerHTML = '<slot-host-test id="inner"><slot></slot><glass-button id="bp" variant="glass">P</glass-button></slot-host-test>';
  }
}

const api = {
  configure,
  resetConfig,
  defineAll: () => {
    define(GlassEffectGroup, GlassButton, GlassSwitch, GlassSurface, GlassConfig, GlassBackdrop);
    for (const element of [SlotHostTest, SlotWrapTest, SlotNestTest]) if (!customElements.get(element.tagName)) customElements.define(element.tagName, element);
  },
  /** Everything but the group, so surfaces can connect before the group is defined. */
  defineMembers: () => define(GlassButton, GlassSwitch, GlassSurface, GlassConfig),
  /** The group class, to define it late (surfaces that connected before it, properties set before the upgrade). */
  defineGroup: () => define(GlassEffectGroup),
  /** Registers the WebGL renderer and declares a page backdrop (a canvas with a red and a blue half). */
  useWebgl: () => {
    registerRenderer(webglRenderer);
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 48;
    const context = canvas.getContext('2d')!;
    context.fillStyle = 'rgb(220, 30, 30)';
    context.fillRect(0, 0, 32, 48);
    context.fillStyle = 'rgb(30, 30, 220)';
    context.fillRect(32, 0, 32, 48);
    setGlassBackdrop(canvas);
  },
  /** The auto-pick helper loads in the same bundle (the default importer is a chunk). */
  useAutoPickChunk: () => setAutoPickImporter(async () => import('../../packages/core/src/glass/auto-pick')),
  /**
   * Whether a shape surface of `group` has drawn glass at the viewport point: the shape it last handed to its renderer holds the point.
   * A member that draws its own glass is checked by the test itself.
   */
  shapeGlassAt: (group: HTMLElement, x: number, y: number): boolean =>
    [...group.shadowRoot!.querySelectorAll<GlassSurface>('.shapes > glass-surface')].some((surface) => {
      const shape = surface[GROUP_DRAWN];
      if (!shape) return false;
      const rect = surface.getBoundingClientRect();
      return shapeField(shape, x - rect.x, y - rect.y) < 0;
    }),
  pendingFrameClients,
  getWebglSurfaceCount,
  getWebglSurfaceMode,
  getAutoPickHostCount,
  getAutoPickResult,
  getEffectGroupStats,
  resetEffectGroupStats,
};

declare global {
  interface Window {
    glassGroup: typeof api;
  }
}

window.glassGroup = api;
