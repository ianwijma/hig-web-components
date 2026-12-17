// Bundled and loaded in a real browser by scroll-handoff.test.ts. Test only, never part of the library.
import { css, html, type TemplateResult } from 'lit';
import { define, DragTracker, GlassElement, ScrollHandoff } from '../../packages/core/src/index';

/**
 * A panel (the draggable part) with a scroller of 1000 px inside, and a plain strip below it that has no scroller.
 * Attributes: `can-expand` (the panel can still grow), `off` (the helper is disabled). `decisions` logs what the
 * helper decided, `drag` what a `DragTracker` next to it did: `start` (the panel drags), `handoff` (the content scrolls,
 * the tracker was cancelled), `end`, `cancel`. Slotted content is not used: the nested element in the shadow root
 * stands for it.
 */
export class GlassHandoffTest extends GlassElement {
  static tagName = 'glass-handoff-test';

  static override styles = css`
    :host {
      display: block;
      inline-size: 300px;
    }
    .panel {
      touch-action: pan-y;
      inline-size: 300px;
      block-size: 300px;
    }
    .scroller {
      overflow-y: auto;
      block-size: 200px;
    }
    .long {
      block-size: 1000px;
    }
    .plain {
      block-size: 100px;
    }
    .short {
      overflow-y: auto;
      block-size: 50px;
    }
  `;

  readonly decisions: string[] = [];
  readonly drag: string[] = [];

  readonly handoff: ScrollHandoff = new ScrollHandoff(this, {
    target: () => this.renderRoot?.querySelector<HTMLElement>('.panel'),
    canExpand: () => this.hasAttribute('can-expand'),
    enabled: () => !this.hasAttribute('off'),
    onDecision: (decision) => this.decisions.push(decision),
  });

  readonly tracker: DragTracker = new DragTracker(this, {
    target: () => this.renderRoot?.querySelector<HTMLElement>('.panel'),
    axis: 'y',
    touchAction: false,
    onStart: (state) => {
      if (this.handoff.decide(state.event) === 'scroll') {
        this.tracker.cancel();
        this.drag.push('handoff');
      } else {
        this.drag.push('start');
      }
    },
    onEnd: () => this.drag.push('end'),
    onCancel: () => this.drag.push('cancel'),
  });

  get scroller(): HTMLElement {
    return this.renderRoot.querySelector<HTMLElement>('.scroller')!;
  }

  protected override render(): TemplateResult {
    return html`<div class="panel" part="panel">
      <div class="scroller"><div class="long"></div></div>
      <div class="plain"></div>
    </div>`;
  }
}

const api = {
  define: () => define(GlassHandoffTest),
};

declare global {
  interface Window {
    glassHandoff: typeof api;
  }
}

window.glassHandoff = api;
