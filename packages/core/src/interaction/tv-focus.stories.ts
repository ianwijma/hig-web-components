import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { css, html, type TemplateResult } from 'lit';
import { define } from '../define';
import { GlassElement } from '../glass-element';
import type { MotionMap } from '../motion/motion-map';
import { FocusLiftController } from './focus-lift';
import { focusRingRule } from './focus-ring';
import { SpatialFocusController } from './spatial-focus';

const meta: Meta = {
  title: 'Foundations/TV focus',
};
export default meta;

type Story = StoryObj;

/**
 * Story-only element: a grid of tiles driven by `SpatialFocusController` (D-pad focus) and `FocusLiftController`
 * (lift and tilt). It is registered by the story, never by the library. The tiles are plain `button` elements in
 * its shadow root; one is disabled and one is hidden, so the grid is uneven and both are skipped.
 */
class GlassTvFocusDemo extends GlassElement {
  static tagName = 'glass-tv-focus-demo';

  static motion: MotionMap = {
    state: { token: 'spring.smooth' },
    drag: { token: 'spring.snappy' },
  };

  static override styles = [
    css`
      :host {
        display: flex;
        flex-direction: column;
        gap: var(--glass-space-control-block-medium);
        inline-size: max-content;
        padding: 24px;
        color: var(--glass-color-label);
      }
      .row {
        display: flex;
        gap: var(--glass-space-control-block-medium);
      }
      .row.offset {
        margin-inline-start: 72px;
      }
      button {
        inline-size: 128px;
        block-size: 80px;
        border: 0;
        border-radius: var(--glass-radius-control);
        background: var(--glass-color-fill-quaternary);
        color: inherit;
        font: inherit;
        transform: perspective(500px) rotateX(calc(var(--glass-tilt-x, 0) * 1deg)) rotateY(calc(var(--glass-tilt-y, 0) * 1deg))
          scale(var(--glass-lift-scale, 1));
        box-shadow: 0 12px 28px color-mix(in srgb, black calc(var(--glass-lift, 0) * 40%), transparent);
      }
      button[data-glass-lifted] {
        background: color-mix(in srgb, var(--glass-color-accent) calc(var(--glass-lift, 0) * 25%), var(--glass-color-fill-quaternary));
      }
      button:disabled {
        color: var(--glass-color-label-secondary);
      }
      button[hidden] {
        display: none;
      }
    `,
    focusRingRule('button:focus-visible'),
  ];

  readonly spatial = new SpatialFocusController(this, { items: () => this.#tiles() });

  readonly lift = new FocusLiftController(this, { items: () => this.#tiles() });

  #tiles(): HTMLElement[] {
    return [...(this.shadowRoot?.querySelectorAll<HTMLElement>('button') ?? [])];
  }

  protected override firstUpdated(): void {
    this.spatial.sync();
  }

  protected override render(): TemplateResult {
    return html`
      <div class="row"><button>Movies</button><button>Shows</button><button>Sports</button><button>Kids</button></div>
      <div class="row"><button>Music</button><button disabled>Live</button><button hidden>Hidden</button><button>News</button></div>
      <div class="row offset"><button>Search</button><button>Library</button></div>
    `;
  }
}

const frame =
  'display:flex;flex-direction:column;gap:12px;padding:12px;background:var(--glass-color-background);color:var(--glass-color-label);font:14px/1.4 var(--glass-font-sans)';

/**
 * A grid of tiles for a remote. Tab enters the grid once; the arrow keys (the D-pad) move to the nearest tile in
 * that direction, including over the shorter last row, and skip the disabled and hidden tiles. At an edge focus
 * stays. The focused tile rises and, with a mouse over it, tilts. With Reduce Motion it stays flat and only fades.
 */
export const Grid: Story = {
  tags: ['focusable'],
  render: () => {
    define(GlassTvFocusDemo);
    return html`<div style=${frame}>
      <glass-tv-focus-demo></glass-tv-focus-demo>
    </div>`;
  },
};
