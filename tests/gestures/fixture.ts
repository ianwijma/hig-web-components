// Bundled and loaded in a real browser by gestures-browser.test.ts. Test only, never part of the library.
import { css, html, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { configure, define, GlassConfig, GlassElement, resetConfig } from '../../packages/core/src/index';
import { DragTracker, type DragState, type DragTrackerOptions } from '../../packages/core/src/gestures/drag-tracker';
import { MotionController } from '../../packages/core/src/motion/motion-controller';
import type { MotionMap } from '../../packages/core/src/motion/motion-map';
import { GlassDragTest } from '../../stories/gestures/drag-test';

export type { GlassDragTest };

/** Test element that only records the states of a drag on both axes, with or without `lockAxis`. */
export class GlassAxisTest extends GlassElement {
  static tagName = 'glass-axis-test';

  static override styles = css`
    :host {
      display: block;
    }
    .pad {
      inline-size: 300px;
      block-size: 300px;
    }
  `;

  /** `lock` locks the drag to the dominant axis. */
  @property({ type: Boolean })
  accessor lock = false;

  /** The state of every callback, in order. */
  states: { kind: string; state: DragState }[] = [];

  readonly #options: DragTrackerOptions = {
    axis: 'both',
    target: () => this.renderRoot?.querySelector<HTMLElement>('.pad'),
    onStart: (state) => this.states.push({ kind: 'start', state }),
    onMove: (state) => this.states.push({ kind: 'move', state }),
    onEnd: (state) => this.states.push({ kind: 'end', state }),
    onCancel: (state) => this.states.push({ kind: 'cancel', state }),
  };

  readonly drag = new DragTracker(this, this.#options);

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.#options.lockAxis = this.lock;
  }

  protected override render(): TemplateResult {
    return html`<div class="pad" part="pad"></div>`;
  }
}

/** Test element whose tracker has no `target` option: the host is the target, and a child in the shadow root takes the touch. */
export class GlassHostTest extends GlassElement {
  static tagName = 'glass-host-test';

  static override styles = css`
    :host {
      display: block;
      inline-size: 200px;
      block-size: 100px;
    }
    .fill {
      inline-size: 100%;
      block-size: 100%;
    }
  `;

  /** `start`, `end` and `cancel` in the order they happened. */
  events: string[] = [];

  readonly drag = new DragTracker(this, {
    axis: 'x',
    onStart: () => this.events.push('start'),
    onEnd: () => this.events.push('end'),
    onCancel: () => this.events.push('cancel'),
  });

  protected override render(): TemplateResult {
    return html`<div class="fill"></div>`;
  }
}

/**
 * Test element with an image, a link and text inside the drag target, and a target that can be swapped
 * by a re-render (`second`): the knob of the first pad or of the second pad.
 */
export class GlassRichTest extends GlassElement {
  static tagName = 'glass-rich-test';

  static motion: MotionMap = { drag: { token: 'spring.bouncy' } };

  static override styles = css`
    :host {
      display: block;
    }
    .pad {
      inline-size: 300px;
      block-size: 100px;
    }
    .pad img {
      display: block;
    }
  `;

  readonly motion = new MotionController(this);

  /** Use the second pad as the target. */
  @property({ type: Boolean })
  accessor second = false;

  /** `start`, `end`, `cancel` and `click` in the order they happened. */
  events: string[] = [];

  /** What `shouldBegin` answers when the slop is passed. */
  allowBegin = true;

  readonly drag = new DragTracker(this, {
    axis: 'x',
    target: () => this.renderRoot?.querySelector<HTMLElement>(this.second ? '.second' : '.first'),
    shouldBegin: () => this.allowBegin,
    onStart: () => this.events.push('start'),
    onMove: (state) => this.motion.track({ x: state.dx }, { target: this.#pad() }),
    onEnd: () => {
      this.events.push('end');
      void this.motion.release({ x: 0 }, { x: 0 }, { target: this.#pad() });
    },
    onCancel: () => {
      this.events.push('cancel');
      void this.motion.release({ x: 0 }, { x: 0 }, { target: this.#pad() });
    },
  });

  #pad(): HTMLElement {
    return this.renderRoot.querySelector<HTMLElement>('.first')!;
  }

  protected override render(): TemplateResult {
    return html`<div class="pad first" part="first">
        <img
          alt=""
          width="40"
          height="40"
          src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40'%3E%3Crect width='40' height='40' fill='red'/%3E%3C/svg%3E"
        />
        <a href="#x" @click=${() => this.events.push('click')}>link</a>
        <p>Some text that a drag could select by accident.</p>
      </div>
      <div class="pad second" part="second">second</div>`;
  }
}

const api = {
  define: () => define(GlassConfig, GlassDragTest, GlassAxisTest, GlassHostTest, GlassRichTest),
  configure,
  resetConfig,
};

declare global {
  interface Window {
    glassGestures: typeof api;
    __defineCalls: number;
    __matchMediaCalls: number;
    __rafCalls: number;
    __registerCalls: number;
  }
}

window.glassGestures = api;
