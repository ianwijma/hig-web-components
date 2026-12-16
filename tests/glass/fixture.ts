// Bundled and loaded in real browsers by glass.test.ts. Test only, never part of the library.
import { css, html } from 'lit';
import {
  GlassBackdrop,
  GlassConfig,
  GlassElement,
  GlassSurface,
  MotionController,
  configure,
  define,
  getGlassBackdrop,
  resetConfig,
  setGlassBackdrop,
  SETTINGS,
  webglRenderer,
  type MotionMap,
} from '../../packages/core/src/index';
import { backdropListenerCount, getGlassBackdropElement } from '../../packages/core/src/glass/backdrop';
import { dprSubscriberCount } from '../../packages/core/src/glass/dpr';
import { engineDetectedForTest } from '../../packages/core/src/glass/engine';
import { pendingFrameClients } from '../../packages/core/src/glass/frame-loop';
import { setAutoPicker, registerRenderer, rendererListenerCount } from '../../packages/core/src/glass/registry';
import {
  getWebglSurfaceCanvas,
  getWebglSurfaceCount,
  getWebglSurfaceMaterial,
  getWebglSurfaceMode,
  getWebglTextureCount,
} from '../../packages/core/src/glass/renderer-webgl';
import { peekSharedGl } from '../../packages/core/src/glass/webgl-context';
import {
  createBatchedRenderer,
  createFakeRenderer,
  createThrowingRenderer,
  createUpdateThrowingRenderer,
} from './fake-renderer';

/** A sheet with a distinctive rule, for the fake renderer's `styles`. */
const fakeStyles = css`
  .fake-sheet-marker {
    color: rgb(1, 2, 3);
  }
`;

/** Wraps a glass surface. Runs one JS spring (`press`, on x) and one CSS run (`enter`, on opacity). */
export class GlassGlassMotionTest extends GlassElement {
  static tagName = 'glass-glass-motion-test';

  static motion: MotionMap = {
    enter: { token: 'spring.smooth' },
    press: { token: 'spring.smooth', interruptible: true },
  };

  readonly motion = new MotionController(this);

  protected override render() {
    return html`<slot></slot>`;
  }
}

/** A plain element (not a glass element) whose shadow root holds a glass surface: the shape of a composing component. Test only. */
export class GlassSurfaceHostTest extends HTMLElement {
  static tagName = 'glass-surface-host-test';

  constructor() {
    super();
    this.attachShadow({ mode: 'open' }).innerHTML =
      '<style>glass-surface{display:block;block-size:100%}</style><glass-surface id="inner" radius="small"><slot></slot></glass-surface>';
  }
}

const api = {
  /** The attribute of every setting that is not global only. */
  settingNames: () => Object.keys(SETTINGS),
  settingAttributes: () => Object.values(SETTINGS).filter((definition) => definition.scope !== 'global').map((definition) => definition.attribute),
  define: () => {
    define(GlassConfig, GlassSurface, GlassBackdrop, GlassGlassMotionTest);
    if (!customElements.get(GlassSurfaceHostTest.tagName)) customElements.define(GlassSurfaceHostTest.tagName, GlassSurfaceHostTest);
  },
  webglRenderer,
  setGlassBackdrop,
  getGlassBackdrop,
  getGlassBackdropElement,
  backdropListenerCount,
  getWebglSurfaceMode,
  getWebglSurfaceCanvas,
  getWebglSurfaceCount,
  getWebglSurfaceMaterial,
  getWebglTextureCount,
  peekSharedGl,
  configure,
  resetConfig,
  registerRenderer,
  setAutoPicker,
  createFakeRenderer,
  createThrowingRenderer,
  createBatchedRenderer,
  createUpdateThrowingRenderer,
  fakeStyles,
  engineDetected: engineDetectedForTest,
  pendingFrameClients,
  rendererListenerCount,
  dprSubscriberCount,
};

declare global {
  interface Window {
    glassSurfaceTest: typeof api;
    __defineCalls: number;
    __rafCalls: number;
    /** Colour-scheme media query `change` listeners added minus removed. Set by the init script of glass.test.ts. */
    __schemeListeners: number;
  }
}

window.glassSurfaceTest = api;
