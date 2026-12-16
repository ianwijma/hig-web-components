import { css, html, type TemplateResult } from 'lit';
import { GlassElement } from '../../packages/core/src/glass-element';
import { ScrollController } from '../../packages/core/src/gestures/scroll';
import { observeScrollEdges, observeScrollMinimise, type ScrollEdges } from '../../packages/core/src/gestures/scroll-hooks';
import { MotionController } from '../../packages/core/src/motion/motion-controller';
import type { MotionMap } from '../../packages/core/src/motion/motion-map';

/**
 * Test element of the scroll controller and the scroll hooks (G16b). It lives outside `src`, so it never ships.
 *
 * A scroller with content that overflows on both axes. The scroll controller bounces the content at the edges
 * when the `scrolling` setting is `ios`; the hooks report the hidden edges and the minimised state, shown below
 * the scroller and recorded in `edgeLog` and `minimiseLog` as test aids.
 *
 * @tagname glass-scroll-test
 * @attr {string} scrolling - `browser` (default) or `ios`, the G3 setting.
 * @csspart scroller - The scrolling element.
 * @csspart content - The content that moves for the bounce.
 * @csspart status - The state the hooks report.
 */
export class GlassScrollTest extends GlassElement {
  static tagName = 'glass-scroll-test';

  static motion: MotionMap = { drag: { token: 'spring.bouncy' }, scroll: { token: 'spring.smooth' } };

  static override styles = css`
    :host {
      display: block;
      padding: var(--glass-space-content);
      background: var(--glass-color-background);
      color: var(--glass-color-label);
    }
    .scroller {
      overflow: auto;
      inline-size: 200px;
      block-size: 150px;
      border-radius: var(--glass-radius-large);
      background: var(--glass-color-background-secondary);
    }
    .scroller:focus-visible {
      outline: var(--glass-width-focus-ring) solid var(--glass-color-accent);
      outline-offset: 2px;
    }
    .content {
      box-sizing: border-box;
      inline-size: 600px;
      block-size: 600px;
      padding: var(--glass-space-content);
      background: linear-gradient(to bottom right, var(--glass-color-accent), var(--glass-color-background-secondary));
    }
    .status {
      margin-block-start: var(--glass-space-content);
    }
  `;

  readonly #motion = new MotionController(this);

  readonly bounce = new ScrollController(this, {
    scroller: () => this.renderRoot?.querySelector<HTMLElement>('.scroller'),
    content: () => this.renderRoot?.querySelector<HTMLElement>('.content'),
    motion: this.#motion,
  });

  /** Test aid: every state the edge hook reported, in order. */
  edgeLog: ScrollEdges[] = [];

  /** Test aid: every state the minimise hook reported, in order. */
  minimiseLog: boolean[] = [];

  #cleanup: (() => void)[] = [];

  /** The scrolling element. Only there after the first render. */
  get scroller(): HTMLElement {
    return this.renderRoot.querySelector<HTMLElement>('.scroller')!;
  }

  /** The content that moves for the bounce. Only there after the first render. */
  get content(): HTMLElement {
    return this.renderRoot.querySelector<HTMLElement>('.content')!;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated) this.#observe();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    for (const stop of this.#cleanup) stop();
    this.#cleanup = [];
  }

  protected override firstUpdated(): void {
    this.#observe();
  }

  #observe(): void {
    if (this.#cleanup.length > 0) return;
    this.#cleanup = [
      observeScrollEdges(this.scroller, (edges) => {
        this.edgeLog.push(edges);
        this.requestUpdate();
      }),
      observeScrollMinimise(this.scroller, (minimised) => {
        this.minimiseLog.push(minimised);
        this.requestUpdate();
      }),
    ];
  }

  protected override render(): TemplateResult {
    const edges = this.edgeLog.at(-1);
    const hidden = edges ? (['top', 'bottom', 'start', 'end'] as const).filter((edge) => edges[edge]).join(' ') : '';
    const minimised = this.minimiseLog.at(-1) ?? false;
    return html`<div class="scroller" part="scroller" tabindex="0">
        <div class="content" part="content">Scroll me</div>
      </div>
      <p class="status" part="status">Hidden past: ${hidden || 'none'}. Minimised: ${minimised ? 'yes' : 'no'}.</p>`;
  }
}
