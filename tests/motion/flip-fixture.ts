// Bundled and loaded in a real browser by flip.test.ts. Test only, never part of the library.
import { html } from 'lit';
import {
  createFlipRecord,
  define,
  flipMeasure,
  flipPlay,
  GlassConfig,
  GlassElement,
  MotionController,
  planFlip,
  playFlipPlan,
  type MotionMap,
} from '../../packages/core/src/index';

/** Owns a motion controller with a `morph` key, like a component that morphs its items. */
export class GlassFlipTest extends GlassElement {
  static tagName = 'glass-flip-test';

  static motion: MotionMap = {
    morph: { token: 'spring.smooth', interruptible: true },
  };

  readonly motion = new MotionController(this);

  protected override render() {
    return html`<slot></slot>`;
  }
}

const api = {
  define: () => define(GlassConfig, GlassFlipTest),
  flipMeasure,
  flipPlay,
  createFlipRecord,
  planFlip,
  playFlipPlan,
};

declare global {
  interface Window {
    glassFlip: typeof api;
    __defineCalls: number;
    __matchMediaCalls: number;
    __listenerCalls: string[];
    __importing: boolean;
  }
}

window.glassFlip = api;
