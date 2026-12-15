// Bundled and loaded in a real browser by dnd-browser.test.ts. Test only, never part of the library.
import { html, type TemplateResult } from 'lit';
import { define, GlassElement } from '../../packages/core/src/index';
import { DragAndDrop, type DropData } from '../../packages/core/src/gestures/drag-drop';
import { GlassDropTest } from '../../stories/gestures/drop-test';

export type { GlassDropTest };

/** Test element for the rejected case and the nested children: one rejecting target with a child, one source. */
export class GlassDropNested extends GlassElement {
  static tagName = 'glass-drop-nested';

  /** `enter`, `leave` and `drop:<text>` in order. */
  log: string[] = [];

  readonly dnd = new DragAndDrop({
    messages: {
      pickedUp: (source) => `up ${source}`,
      dropped: (source, target) => `dropped ${source} ${target}`,
      cancelled: (source) => `cancelled ${source}`,
    },
  });

  protected override firstUpdated(): void {
    const root = this.renderRoot;
    this.dnd.target(root.querySelector<HTMLElement>('#open')!, {
      label: () => 'open',
      onEnter: () => this.log.push('enter'),
      onLeave: () => this.log.push('leave'),
      onDrop: (data: DropData) => this.log.push(`drop:${data.getData('text/plain')}`),
    });
    this.dnd.target(root.querySelector<HTMLElement>('#picky')!, {
      label: () => 'picky',
      accept: (types) => types.includes('application/x-none'),
      onDrop: () => this.log.push('picky-drop'),
    });
  }

  protected override render(): TemplateResult {
    return html`<div id="open" tabindex="0"><span id="child">child</span></div>
      <div id="picky" tabindex="0">picky</div>`;
  }
}

const api = {
  define: () => define(GlassDropTest, GlassDropNested),
  DragAndDrop,
};

declare global {
  interface Window {
    glassDnd: typeof api;
    __defineCalls: number;
  }
}

window.glassDnd = api;
