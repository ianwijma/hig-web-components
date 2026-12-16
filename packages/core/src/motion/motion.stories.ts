import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { css, html, svg, type TemplateResult } from 'lit';
import { define } from '../define';
import { GlassElement } from '../glass-element';
import { MOTION_TOKENS } from '../tokens/motion';
import { MOTION_TOKEN_DATA } from '../tokens/motion.generated';
import { MotionController } from './motion-controller';
import type { MotionMap } from './motion-map';
import { springValue } from './spring';

interface MotionArgs {
  /** Motion level of the demo. `reduced` is the Reduce Motion rule: movement becomes a fade. */
  motion: 'full' | 'reduced';
}

const meta: Meta<MotionArgs> = {
  title: 'Foundations/Motion',
  args: { motion: 'full' },
  argTypes: { motion: { control: 'inline-radio', options: ['full', 'reduced'] } },
};
export default meta;

type Story = StoryObj<MotionArgs>;

const PLOT = { width: 280, height: 150, left: 28, top: 12, bottom: 22, right: 8, maxValue: 1.2, steps: 80 } as const;

/** The curve of one token as an SVG path, from the solver. The x axis is the settle time of the slowest token. */
function curve(id: (typeof MOTION_TOKENS)[number]['id'], longest: number): string {
  const data = MOTION_TOKEN_DATA[id]!;
  const w = PLOT.width - PLOT.left - PLOT.right;
  const h = PLOT.height - PLOT.top - PLOT.bottom;
  const points: string[] = [];
  for (let i = 0; i <= PLOT.steps; i++) {
    const t = (longest * i) / PLOT.steps;
    const value = springValue(data.physical, Math.min(t, data.settle), 0, 1).value;
    const x = PLOT.left + (w * i) / PLOT.steps;
    const y = PLOT.top + h * (1 - value / PLOT.maxValue);
    points.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return points.join(' ');
}

class GlassMotionCurves extends GlassElement {
  static tagName = 'glass-motion-curves';

  static override styles = css`
    :host {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      padding: 12px;
      background: var(--glass-color-background);
      color: var(--glass-color-label);
      font: 12px/1.4 var(--glass-font-sans);
    }
    figure {
      margin: 0;
    }
    figcaption {
      margin-bottom: 4px;
    }
    .axis {
      stroke: var(--glass-color-label-tertiary);
      stroke-width: 1;
      fill: none;
    }
    .target {
      stroke: var(--glass-color-label-tertiary);
      stroke-dasharray: 4 3;
    }
    .curve {
      stroke: var(--glass-color-accent);
      stroke-width: 2;
      fill: none;
    }
    text {
      fill: var(--glass-color-label);
      font-size: 10px;
    }
  `;

  protected override render(): TemplateResult {
    const longest = Math.max(...MOTION_TOKENS.map((token) => MOTION_TOKEN_DATA[token.id]!.settle));
    const w = PLOT.width - PLOT.left - PLOT.right;
    const h = PLOT.height - PLOT.top - PLOT.bottom;
    const one = PLOT.top + h * (1 - 1 / PLOT.maxValue);
    return html`${MOTION_TOKENS.map((token) => {
      const data = MOTION_TOKEN_DATA[token.id]!;
      const settled = PLOT.left + w * (data.settle / longest);
      const label = `${token.id}, settles in ${Math.round(data.settle * 1000)} ms`;
      return html`<figure>
        <figcaption>${token.id}: ${Math.round(data.settle * 1000)} ms</figcaption>
        ${svg`<svg width=${PLOT.width} height=${PLOT.height} viewBox="0 0 ${PLOT.width} ${PLOT.height}" role="img" aria-label=${label}>
          <path class="axis" d="M${PLOT.left} ${PLOT.top} V${PLOT.height - PLOT.bottom} H${PLOT.width - PLOT.right}" />
          <path class="axis target" d="M${PLOT.left} ${one} H${PLOT.width - PLOT.right}" />
          <path class="axis" d="M${settled} ${PLOT.height - PLOT.bottom} v4" />
          <text x=${PLOT.left - 4} y=${one + 3} text-anchor="end">1</text>
          <text x=${PLOT.left - 4} y=${PLOT.height - PLOT.bottom + 3} text-anchor="end">0</text>
          <text x=${settled} y=${PLOT.height - 4} text-anchor="middle">${Math.round(data.settle * 1000)} ms</text>
          <path class="curve" d=${curve(token.id, longest)} />
        </svg>`}
      </figure>`;
    })}`;
  }
}

/** The curves of the motion tokens, drawn from the spring solver. 1 is the target; a curve above it overshoots. */
export const Curves: Story = {
  render: () => {
    define(GlassMotionCurves);
    return html`<glass-motion-curves></glass-motion-curves>`;
  },
};

/**
 * Story-only element: it declares a motion map, creates a `MotionController` and runs the
 * animations. It is registered by the story, never by the library.
 */
class GlassMotionDemo extends GlassElement {
  static tagName = 'glass-motion-demo';

  static motion: MotionMap = {
    enter: { token: 'spring.snappy' },
    exit: { token: 'spring.smooth' },
    press: { token: 'spring.snappy', interruptible: true },
    state: { token: 'spring.bouncy' },
    drag: { token: 'spring.bouncy' },
  };

  static override styles = css`
    :host {
      display: block;
      padding: 12px;
      background: var(--glass-color-background);
      color: var(--glass-color-label);
      font: 14px/1.4 var(--glass-font-sans);
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      margin: 0 0 12px;
    }
    button {
      font: inherit;
      color: var(--glass-color-label);
      background: var(--glass-color-fill);
      border: 0;
      border-radius: var(--glass-radius-control);
      padding: var(--glass-space-control-block-medium) var(--glass-space-control-inline-medium);
      cursor: pointer;
    }
    .card {
      width: 120px;
      padding: 12px;
      border-radius: var(--glass-radius-sheet);
      background: var(--glass-color-background-secondary);
      border: var(--glass-width-separator) solid var(--glass-color-label-tertiary);
    }
    .chip {
      border: var(--glass-width-field-ring) solid var(--glass-color-accent);
    }
    .pill {
      position: relative;
      width: 48px;
      height: 28px;
      border-radius: var(--glass-radius-capsule);
      background: color-mix(in srgb, var(--glass-color-accent) calc(var(--glass-demo-progress, 0) * 100%), var(--glass-color-fill));
    }
    .pill::after {
      content: '';
      position: absolute;
      inset: 2px auto 2px 2px;
      width: 24px;
      border-radius: var(--glass-radius-capsule);
      background: var(--glass-color-background);
      translate: calc(var(--glass-demo-progress, 0) * 20px) 0;
    }
    .track {
      width: 260px;
      height: 36px;
      border-radius: var(--glass-radius-capsule);
      background: var(--glass-color-fill-secondary);
    }
    .thumb {
      width: 36px;
      height: 36px;
      padding: 0;
      border-radius: var(--glass-radius-capsule);
      background: var(--glass-color-accent);
      touch-action: none;
      cursor: grab;
    }
    .hint {
      margin: 8px 0 0;
    }
  `;

  // Private: a public `motion` field would shadow the `motion` setting (docs/conventions.md, member/setting-name).
  readonly #motion = new MotionController(this);
  #on = false;

  #part<T extends HTMLElement>(id: string): T {
    return this.renderRoot.querySelector<T>(`#${id}`)!;
  }

  // A run resolves with `true` when it reached its end and `false` when something interrupted it.
  // Follow-up work checks that: here the chip springs back only if the press was not cut short.
  enter = (): Promise<boolean> =>
    this.#motion.run('enter', { opacity: 1, y: 0, scale: 1 }, { target: this.#part('card'), from: { opacity: 0, y: 24, scale: 0.9 } });

  exit = (): Promise<boolean> => this.#motion.run('exit', { opacity: 0, y: 24, scale: 0.9 }, { target: this.#part('card') });

  press = async (): Promise<void> => {
    const target = this.#part('chip');
    if (await this.#motion.run('press', { scale: 0.88 }, { target })) {
      await this.#motion.run('press', { scale: 1 }, { target });
    }
  };

  toggle = (): Promise<boolean> => {
    this.#on = !this.#on;
    return this.#motion.run('state', { '--glass-demo-progress': this.#on ? 1 : 0 }, { target: this.#part('pill') });
  };

  #start: { pointer: number; offset: number; at: number; x: number; velocity: number } | undefined;

  #move(event: PointerEvent): void {
    const start = this.#start;
    if (!start || event.pointerId !== start.pointer) return;
    const max = this.#part('track').clientWidth - this.#part('thumb').offsetWidth;
    const x = Math.min(Math.max(event.clientX - start.offset, 0), max);
    const dt = (event.timeStamp - start.at) / 1000;
    if (dt > 0) start.velocity = (x - start.x) / dt;
    start.at = event.timeStamp;
    start.x = x;
    this.#motion.track({ x }, { target: this.#part('thumb') });
  }

  #drop(event: PointerEvent): void {
    const start = this.#start;
    if (!start || event.pointerId !== start.pointer) return;
    this.#start = undefined;
    void this.#motion.release({ x: 0 }, { x: start.velocity }, { target: this.#part('thumb') });
  }

  #grab(event: PointerEvent): void {
    const thumb = this.#part('thumb');
    thumb.setPointerCapture(event.pointerId);
    const x = this.#motion.current('x', thumb) ?? 0;
    this.#start = { pointer: event.pointerId, offset: event.clientX - x, at: event.timeStamp, x, velocity: 0 };
  }

  protected override render(): TemplateResult {
    return html`
      <div class="row">
        <button @click=${this.enter}>Enter</button>
        <button @click=${this.exit}>Exit</button>
        <button @click=${this.press}>Press</button>
        <button @click=${this.toggle}>State</button>
      </div>
      <div class="row">
        <div id="card" class="card">Card: enter and exit</div>
        <button id="chip" class="chip">Press target</button>
        <div id="pill" class="pill"></div>
      </div>
      <div id="track" class="track">
        <button
          id="thumb"
          class="thumb"
          aria-label="Drag"
          @pointerdown=${this.#grab}
          @pointermove=${this.#move}
          @pointerup=${this.#drop}
          @pointercancel=${this.#drop}
        ></button>
      </div>
      <p class="hint">Drag the thumb and let go. In reduced motion the thumb still follows you, and the other animations fade.</p>
    `;
  }
}

/**
 * Enter, exit, press, state and drag, each run by a `MotionController` from the component's motion map.
 * Use the `motion` control to switch to the Reduce Motion rule. The first render is static.
 */
export const Demo: Story = {
  render: ({ motion }) => {
    define(GlassMotionDemo);
    return html`<glass-motion-demo motion=${motion}></glass-motion-demo>`;
  },
};
