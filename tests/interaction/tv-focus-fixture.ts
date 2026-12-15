// Bundled and loaded in a real browser by tv-focus.test.ts. Test only, never part of the library.
import { css, html } from 'lit';
import {
  configure,
  define,
  FocusLiftController,
  GlassConfig,
  GlassElement,
  SpatialFocusController,
  type GlassRemoteAction,
  type MotionMap,
} from '../../packages/core/src/index';

/**
 * A grid of tiles that uses both TV focus controllers. Rows (tiles are `button`s, 100 by 60, 20 apart):
 *
 *     a b c d
 *     e f g h      f is disabled, g is hidden
 *       i j        the last row sits 60 to the right
 */
export class GlassTvFocusTest extends GlassElement {
  static tagName = 'glass-tv-focus-test';

  static motion: MotionMap = {
    state: { token: 'spring.snappy' },
    drag: { token: 'spring.snappy' },
  };

  static override styles = css`
    :host {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    .row {
      display: flex;
      gap: 20px;
    }
    .row.offset {
      margin-inline-start: 60px;
    }
    button {
      inline-size: 100px;
      block-size: 60px;
      transform: perspective(400px) rotateX(calc(var(--glass-tilt-x, 0) * 1deg)) rotateY(calc(var(--glass-tilt-y, 0) * 1deg))
        scale(var(--glass-lift-scale, 1));
      box-shadow: 0 8px 24px rgb(0 0 0 / calc(var(--glass-lift, 0) * 0.4));
    }
    button[hidden] {
      display: none;
    }
  `;

  /** Actions that reached `onAction`, in order. */
  actions: string[] = [];

  readonly spatial = new SpatialFocusController(this, {
    items: () => this.#tiles(),
    onAction: (action: GlassRemoteAction) => this.actions.push(action),
  });

  readonly lift = new FocusLiftController(this, { items: () => this.#tiles() });

  #tiles(): HTMLElement[] {
    return [...(this.shadowRoot?.querySelectorAll<HTMLElement>('button') ?? [])];
  }

  protected override firstUpdated(): void {
    this.spatial.sync();
  }

  protected override render() {
    return html`
      <div class="row"><button>a</button><button>b</button><button>c</button><button>d</button></div>
      <div class="row"><button>e</button><button disabled>f</button><button hidden>g</button><button>h</button></div>
      <div class="row offset"><button>i</button><button>j</button></div>
    `;
  }
}

const api = {
  define: () => define(GlassConfig, GlassTvFocusTest),
  configure,
};

declare global {
  interface Window {
    glassTvFocus: typeof api;
    __defineCalls: number;
    __matchMediaCalls: number;
    __listenerCalls: string[];
    __importing: boolean;
    __dispatched: string[];
    __keys: string[];
  }
}

window.glassTvFocus = api;
