// Bundled and loaded in real browsers by glass.test.ts. Test only, never part of the library.
import { html } from 'lit';
import {
  GlassConfig,
  GlassElement,
  GlassSurface,
  MotionController,
  configure,
  define,
  resetConfig,
  type MotionMap,
} from '../../packages/core/src/index';
import { pendingFrameClients } from '../../packages/core/src/glass/frame-loop';
import { setAutoPicker, registerRenderer, rendererListenerCount } from '../../packages/core/src/glass/registry';
import { createFakeRenderer, createThrowingRenderer } from './fake-renderer';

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

const api = {
  define: () => define(GlassConfig, GlassSurface, GlassGlassMotionTest),
  configure,
  resetConfig,
  registerRenderer,
  setAutoPicker,
  createFakeRenderer,
  createThrowingRenderer,
  pendingFrameClients,
  rendererListenerCount,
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
