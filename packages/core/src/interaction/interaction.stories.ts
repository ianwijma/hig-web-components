import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { css, html, type PropertyValues, type TemplateResult, unsafeCSS } from 'lit';
import { define } from '../define';
import { GlassElement } from '../glass-element';
import { MotionController } from '../motion/motion-controller';
import type { MotionMap } from '../motion/motion-map';
import { FocusRingController, focusRingStyles } from './focus-ring';
import { HoverController, hoverStyles } from './hover';
import { PRESS_SCALE, PressController } from './press';

const meta: Meta = {
  title: 'Foundations/Interaction',
};
export default meta;

type Story = StoryObj;

type Force = 'rest' | 'hover' | 'pressed' | 'focus';
type Ring = 'browser' | 'apple';

/**
 * Story-only element: a button-like demo that uses the press, hover and focus ring controllers over a native
 * button. `force` and `ring` freeze one look for the snapshots. It is registered by the story, never by the library.
 */
class GlassInteractionDemo extends GlassElement {
  static tagName = 'glass-interaction-demo';

  static motion: MotionMap = { press: { token: 'spring.snappy', interruptible: true } };

  static override properties = {
    force: { type: String },
    ring: { type: String },
  };

  static override styles = [
    css`
      :host {
        display: inline-block;
        padding: 6px;
      }
      button {
        font: inherit;
        color: var(--glass-color-label);
        background: var(--glass-color-fill-quaternary);
        border: 0;
        border-radius: var(--glass-radius-control);
        padding: var(--glass-space-control-block-medium) var(--glass-space-control-inline-medium);
        cursor: pointer;
      }
      :host(:state(pressed)) button {
        background: color-mix(in srgb, var(--glass-color-fill) 75%, var(--glass-color-label));
        transform: scale(${unsafeCSS(PRESS_SCALE)});
      }
      /* The frozen focus look: the real ring needs real keyboard focus. */
      :host(:state(frozen-focus)) button {
        outline: auto;
      }
      :host(:state(frozen-focus):state(focus-ring-apple)) button {
        outline: none;
        box-shadow: 0 0 0 calc(var(--glass-width-focus-ring) + var(--glass-width-focus-ring-inner))
          color-mix(in srgb, var(--glass-color-accent) 50%, transparent);
      }
    `,
    hoverStyles(css`
      :host(:state(hover)) button {
        background: var(--glass-color-fill-secondary);
      }
    `),
    focusRingStyles,
  ];

  declare force: Force;
  declare ring: Ring | undefined;

  readonly motion = new MotionController(this);
  readonly press = new PressController(this, {
    onChange: (pressed) => this.#set('pressed', pressed),
    motion: this.motion,
    motionTarget: () => this.renderRoot.querySelector('button'),
  });
  readonly hover = new HoverController(this, { onChange: (hovered) => this.#set('hover', hovered) });
  readonly focusRing = new FocusRingController(this, {
    onChange: (style) => this.#set('focus-ring-apple', style === 'apple'),
  });

  constructor() {
    super();
    this.force = 'rest';
  }

  #set(name: string, on: boolean): void {
    // A frozen look wins over the live state.
    if (this.force !== 'rest' && this.force !== 'focus' && (name === 'pressed' || name === 'hover')) return;
    if (name === 'focus-ring-apple' && this.ring) return;
    this.setCustomState(name, on);
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    this.setCustomState('pressed', this.force === 'pressed' || this.press.pressed);
    this.setCustomState('hover', this.force === 'hover' || this.hover.hovered);
    this.setCustomState('frozen-focus', this.force === 'focus');
    this.setCustomState('focus-ring-apple', this.ring ? this.ring === 'apple' : this.focusRing.style === 'apple');
  }

  protected override render(): TemplateResult {
    return html`<button part="control"><slot></slot></button>`;
  }
}

/**
 * Rest, hover, pressed and focus, with the browser ring and the Apple ring. The looks are frozen for the
 * snapshot. Hover the buttons, press them with the mouse, touch or Space, and Tab to them to see the real thing.
 * The Apple ring is the global `focusRing` setting (`configure({ focusRing: 'apple' })`).
 */
export const States: Story = {
  render: () => {
    define(GlassInteractionDemo);
    const row = (ring: Ring): TemplateResult => html`
      <div style="display:flex;align-items:center;gap:12px">
        <span style="width:90px">${ring}</span>
        ${(['rest', 'hover', 'pressed', 'focus'] as const).map(
          (force) => html`<glass-interaction-demo force=${force} ring=${ring}>${force}</glass-interaction-demo>`,
        )}
      </div>
    `;
    return html`<div
      style="display:flex;flex-direction:column;gap:12px;padding:12px;background:var(--glass-color-background);color:var(--glass-color-label);font:14px/1.4 var(--glass-font-sans)"
    >
      ${row('browser')} ${row('apple')}
    </div>`;
  },
};

/** One live button. It follows the real mouse, touch, pen and keyboard, and the global focus ring setting. */
export const Live: Story = {
  render: () => {
    define(GlassInteractionDemo);
    return html`<div style="padding:12px;background:var(--glass-color-background)">
      <glass-interaction-demo>Press me</glass-interaction-demo>
    </div>`;
  },
};
