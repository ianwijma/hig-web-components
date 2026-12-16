// Bundled and loaded in a real browser by interaction.test.ts. Test only, never part of the library.
import { css, html } from 'lit';
import {
  configure,
  define,
  FocusRingController,
  focusRingStyles,
  GlassConfig,
  GlassElement,
  HoverController,
  MotionController,
  PressController,
  resetConfig,
  type MotionMap,
} from '../../packages/core/src/index';

/** A button-like element that uses the press, hover and focus ring controllers over a native button. */
export class GlassPressTest extends GlassElement {
  static tagName = 'glass-press-test';

  static motion: MotionMap = { press: { token: 'spring.snappy', interruptible: true } };

  static override properties = { disabled: { type: Boolean, reflect: true } };

  static override styles = [
    css`
      :host {
        display: inline-block;
      }
      button {
        font: inherit;
        padding: 12px 24px;
        border-radius: var(--glass-radius-control);
        border: 0;
        background: var(--glass-color-fill);
        color: var(--glass-color-label);
      }
    `,
    focusRingStyles,
  ];

  declare disabled: boolean;

  readonly motion = new MotionController(this);
  readonly press = new PressController(this, {
    onChange: (pressed, origin) => {
      this.setCustomState('pressed', pressed);
      this.pressChanges.push({ pressed, origin });
    },
    disabled: () => this.disabled,
    motion: this.motion,
    motionTarget: () => this.renderRoot.querySelector('button'),
  });
  readonly hover = new HoverController(this, {
    onChange: (hovered) => this.setCustomState('hover', hovered),
    disabled: () => this.disabled,
  });
  readonly ring = new FocusRingController(this, {
    onChange: (style) => this.setCustomState('focus-ring-apple', style === 'apple'),
  });

  /** Every press change with the origin the controller reported. */
  pressChanges: { pressed: boolean; origin: { x: number; y: number } | null }[] = [];

  /** Native clicks that reached the host. */
  clicks = 0;

  /** When true, a click disables the element, like a button that submits once. */
  disableOnClick = false;

  constructor() {
    super();
    this.disabled = false;
    this.addEventListener('click', () => {
      this.clicks++;
      if (this.disableOnClick) this.disabled = true;
    });
  }

  protected override render() {
    return html`<button part="control" ?disabled=${this.disabled}><slot></slot></button>`;
  }
}

const api = {
  define: () => define(GlassConfig, GlassPressTest),
  configure,
  resetConfig,
};

declare global {
  interface Window {
    glassInteraction: typeof api;
    __defineCalls: number;
    __matchMediaCalls: number;
    __listenerCalls: string[];
    __importing: boolean;
  }
}

window.glassInteraction = api;
