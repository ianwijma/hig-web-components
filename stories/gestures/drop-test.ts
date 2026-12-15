import { css, html, type TemplateResult } from 'lit';
import { GlassElement } from '../../packages/core/src/glass-element';
import { DragAndDrop, type DropData } from '../../packages/core/src/gestures/drag-drop';

/** The sources: id and the data type they carry. */
const SOURCES = [
  { id: 'apple', type: 'text/plain' },
  { id: 'pear', type: 'text/plain' },
  { id: 'note', type: 'application/x-note' },
] as const;

/**
 * Test element of the drag and drop helper (G16b). It lives outside `src`, so it never ships.
 *
 * Three focusable sources (two of `text/plain`, one of a note type) and two targets. The `any` target takes
 * everything, the `text` target only `text/plain`. Pointer drag and keyboard (Space or Enter to pick up and
 * drop, Tab between them, Escape to cancel) end in the same drop. The fields `drops` and `events` record
 * what happened, as test aids.
 *
 * @tagname glass-drop-test
 * @csspart source - A source.
 * @csspart target - A target.
 */
export class GlassDropTest extends GlassElement {
  static tagName = 'glass-drop-test';

  static override styles = css`
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--glass-space-content);
      padding: var(--glass-space-content);
      background: var(--glass-color-background);
      color: var(--glass-color-label);
    }
    .row {
      display: flex;
      gap: var(--glass-space-content);
    }
    .source,
    .target {
      box-sizing: border-box;
      padding: var(--glass-space-content);
      border-radius: var(--glass-radius-capsule);
    }
    .source {
      background: var(--glass-color-fill);
      cursor: grab;
    }
    .target {
      background: var(--glass-color-background-secondary);
    }
    .target[data-over] {
      outline: var(--glass-width-focus-ring) solid var(--glass-color-accent);
    }
    .source[data-picked] {
      outline: var(--glass-width-focus-ring) dashed var(--glass-color-accent);
    }
    .source:focus-visible,
    .target:focus-visible {
      outline: var(--glass-width-focus-ring) solid var(--glass-color-accent);
      outline-offset: 2px;
    }
  `;

  /** Test aid: every drop, in order. */
  drops: { target: string; types: readonly string[]; text: string; keyboard: boolean }[] = [];

  /** Test aid: `start`, `end` and `over` records in order. */
  events: string[] = [];

  #stops: (() => void)[] = [];

  readonly dnd = new DragAndDrop({
    messages: {
      pickedUp: (source) => `${source} picked up`,
      dropped: (source, target) => `${source} dropped on ${target}`,
      cancelled: (source) => `${source} cancelled`,
      rejected: (source, target) => `${target} does not take ${source}`,
    },
  });

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated) this.#register();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#unregister();
  }

  protected override firstUpdated(): void {
    this.#register();
  }

  #unregister(): void {
    this.dnd.disconnect();
    this.#stops = [];
  }

  #register(): void {
    if (this.#stops.length > 0) return;
    const root = this.renderRoot;
    for (const { id, type } of SOURCES) {
      const element = root.querySelector<HTMLElement>(`[data-source="${id}"]`)!;
      this.#stops.push(
        this.dnd.source(element, {
          label: () => id,
          data: () => ({ [type]: id }),
          onStart: (keyboard) => {
            element.toggleAttribute('data-picked', true);
            this.events.push(`start:${id}:${keyboard ? 'keyboard' : 'pointer'}`);
          },
          onEnd: (dropped, keyboard) => {
            element.removeAttribute('data-picked');
            this.events.push(`end:${id}:${dropped}:${keyboard ? 'keyboard' : 'pointer'}`);
          },
        }),
      );
    }
    for (const name of ['any', 'text'] as const) {
      const element = root.querySelector<HTMLElement>(`[data-target="${name}"]`)!;
      this.#stops.push(
        this.dnd.target(element, {
          label: () => name,
          accept: name === 'text' ? (types) => types.includes('text/plain') : undefined,
          dropEffect: 'move',
          onEnter: () => {
            element.toggleAttribute('data-over', true);
            this.events.push(`enter:${name}`);
          },
          onLeave: () => {
            element.removeAttribute('data-over');
            this.events.push(`leave:${name}`);
          },
          onDrop: (data: DropData) =>
            this.drops.push({
              target: name,
              types: data.types,
              text: data.getData(data.types[0] ?? ''),
              keyboard: data.keyboard,
            }),
        }),
      );
    }
  }

  protected override render(): TemplateResult {
    return html`<div class="row">
        ${SOURCES.map(
          ({ id }) => html`<div class="source" part="source" data-source=${id} role="button" tabindex="0">${id}</div>`,
        )}
      </div>
      <div class="row">
        ${(['any', 'text'] as const).map(
          (name) =>
            html`<div class="target" part="target" data-target=${name} role="button" tabindex="0">${name}</div>`,
        )}
      </div>`;
  }
}
