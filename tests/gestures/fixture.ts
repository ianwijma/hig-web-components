// Bundled and loaded in a real browser by gestures-browser.test.ts. Test only, never part of the library.
import { css, html, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { configure, define, GlassConfig, GlassElement, resetConfig } from '../../packages/core/src/index';
import { DragTracker, type DragState, type DragTrackerOptions } from '../../packages/core/src/gestures/drag-tracker';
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

const api = {
  define: () => define(GlassConfig, GlassDragTest, GlassAxisTest),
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
