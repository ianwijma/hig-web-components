// Bundled and loaded in a real browser by motion.test.ts. Test only, never part of the library.
import { html } from 'lit';
import { define, GlassConfig, GlassElement, MotionController, type MotionMap } from '../../packages/core/src/index';
import { MOTION_TOKEN_DATA } from '../../packages/core/src/tokens/motion.generated';

/** Declares enter, exit, press, state, drag and loop. Press and drag run as a JS spring, loop as an endless linear animation, the others as CSS `linear()`. */
export class GlassMotionTest extends GlassElement {
  static tagName = 'glass-motion-test';

  static motion: MotionMap = {
    enter: { token: 'spring.snappy' },
    exit: { token: 'spring.smooth' },
    press: { token: 'spring.snappy', interruptible: true },
    state: { token: 'spring.bouncy', movement: ['--glass-test-move'] },
    drag: { token: 'spring.bouncy' },
    loop: { token: 'loop.spinner', movement: ['--glass-test-move'] },
  };

  readonly motion = new MotionController(this);

  protected override render() {
    return html`<slot></slot>`;
  }
}

const api = {
  define: () => define(GlassConfig, GlassMotionTest),
  tokenData: MOTION_TOKEN_DATA,
};

declare global {
  interface Window {
    glassMotion: typeof api;
    __matchMediaCalls: number;
    __rafCalls: number;
    __registerCalls: number;
  }
}

window.glassMotion = api;
