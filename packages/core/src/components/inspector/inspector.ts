import { html, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassPaneBase, PANE_ELEMENT_ID, type GlassPaneEdge, type GlassPaneMetrics } from '../../bases/pane-base';
import type { MotionMap } from '../../motion/motion-map';
import { inspectorStyles } from './inspector.styles';

/** The motion channel that holds how far the column is opened (0 to 1). It is movement: Reduce Motion makes it jump. */
const REVEAL = '--glass-inspector-reveal';

/**
 * The trailing detail pane of a `glass-split-view` (C5-15), like SwiftUI's `inspector`. It wraps a real
 * `<aside part="base">` in its shadow root, named by `label`. It is closed until `open` is set. Its width, the divider
 * on its leading edge and the keys are the ones of {@link GlassPaneBase}; dragging the divider to the left widens it.
 * Defaults: 320 px wide, between 240 and 420 (provisional, S36-d).
 *
 * - Open: the column slides in from the trailing edge, fades in, and the row makes room for it. Closed: the same the
 *   other way, then it is `display: none` and `inert`. Under Reduce Motion the column fades and the room appears at once.
 *   An inspector that is open when it first renders does not animate.
 * - `toggle`: every change of `open` (the attribute, the property or Escape) fires the native `ToggleEvent`, like
 *   `<details>` and a popover, with `oldState` and `newState` (`closed` or `open`).
 * - Compact width (S36-b, like SwiftUI): an open inspector is a sheet-like overlay from the bottom edge of the split view,
 *   over the rest, full width of the view, up to the height of a large sheet; longer content scrolls inside it. It slides up and
 *   down (Reduce Motion: it fades). Like a sheet, opening it moves the focus into it and closing it returns the focus to where it
 *   was; Escape closes it while the focus is inside it (and nothing inside has handled the key).
 * - Focus: closing an inspector that holds the focus returns it to the control that had it when the user opened the inspector,
 *   else to a pane of the view; it never falls to the page.
 * - `inert`: the closed inspector is `inert`. An `inert` the app set is kept and comes back when the inspector opens.
 *
 * It is not form-associated.
 *
 * Server rendering: before the tag is defined the content of a closed inspector is plain text on the page. Hide it until then
 * with `glass-inspector:not(:defined):not([open]) { display: none; }` in the page's CSS (also for the panes the view hides in
 * compact width, see `glass-split-view`).
 *
 * @example
 * // <glass-split-view>
 * //   <glass-split-pane label="Files">…</glass-split-pane>
 * //   <glass-split-pane label="Preview">…</glass-split-pane>
 * //   <glass-inspector label="Details" open>…</glass-inspector>
 * // </glass-split-view>
 *
 * @tagname glass-inspector
 *
 * @cssstate closed - The inspector is closed and its exit motion has ended: it is not rendered.
 * @cssstate revealing - The open or close motion runs.
 *
 * @attr {boolean} open - The inspector is shown.
 *
 * @fires toggle - The inspector opened or closed (every change of `open`). `ToggleEvent` with `oldState` and `newState`. Native event, like `<details>`; it does not bubble.
 */
export class GlassInspector extends GlassPaneBase {
  static tagName = 'glass-inspector';

  static override styles = [GlassPaneBase.styles, inspectorStyles];

  /** `enter` and `exit` slide, fade and open the column (`x`, `y` and the reveal channel are movement). */
  static motion: MotionMap = {
    enter: { token: 'spring.smooth', movement: [REVEAL] },
    exit: { token: 'spring.smooth', movement: [REVEAL] },
  };

  /** The inspector is shown. Every change fires `toggle`. */
  @property({ type: Boolean, reflect: true })
  accessor open = false;

  /** Whether the first update has run (that one does not animate and fires nothing). */
  #started = false;
  /** True from the end of the exit motion until the next open: the inspector is not rendered. */
  #closed = true;
  /** Counts the open and close runs: a run that ended after a newer one began does nothing more. */
  #run = 0;
  /** The `inert` value the app had when the inspector closed; undefined while the inspector holds no `inert` of its own. */
  #appInert: boolean | undefined;
  /** Where the focus was when the user opened the inspector. */
  #invoker: Element | undefined;

  protected override get edge(): GlassPaneEdge {
    return 'leading';
  }

  protected override get metrics(): GlassPaneMetrics {
    return { width: '--glass-size-inspector-width', min: '--glass-size-inspector-min-width', max: '--glass-size-inspector-max-width' };
  }

  constructor() {
    super();
    // Escape closes the overlay in compact width, when the focus is inside it (the event reaches the host from there).
    this.addEventListener('keydown', this.#onEscape);
  }

  /** Escape closes the overlay in compact width. Only for a key press that started inside the inspector and that nothing inside handled. */
  readonly #onEscape = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.defaultPrevented || !this.open || !this.hasCustomState('stacked')) return;
    event.preventDefault();
    this.open = false;
  };

  /** Sets `inert` for a closed inspector and gives back the value the app had set when it opens. */
  #setClosedInert(closed: boolean): void {
    if (closed && this.#appInert === undefined) {
      this.#appInert = this.inert;
      this.inert = true;
    } else if (!closed && this.#appInert !== undefined) {
      this.inert = this.#appInert;
      this.#appInert = undefined;
    }
  }

  /** The element that has the focus, through the shadow roots. */
  #deepActive(): Element | null {
    let active = (this.getRootNode() as Document | ShadowRoot).activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    return active;
  }

  /** Opened by the user: remember where the focus was. */
  #rememberInvoker(): void {
    const active = this.#deepActive();
    this.#invoker = active && !this.contains(active) && active !== document.body ? active : undefined;
  }

  /**
   * In compact width (the overlay, like a sheet) the focus moves in. It waits for the view: opening can itself make the view
   * stack (the row is too narrow for the panes and this inspector), and the view does that while the `toggle` event is handled.
   */
  async #focusIn(): Promise<void> {
    const run = this.#run;
    await this.updateComplete;
    if (run !== this.#run || !this.open || !this.hasCustomState('stacked')) return;
    this.focusContent();
  }

  /** Whether the view is stacked, as the view last said. The inspector keeps its own `stacked` state until its exit motion ends. */
  #viewStacked = false;
  /** The exit motion runs. */
  #exiting = false;

  /** @internal */
  override applyLayout(flexible: boolean, stacked: boolean): void {
    this.#viewStacked = stacked;
    // The view un-stacks as soon as the inspector closes. The overlay stays an overlay until it has slid out.
    if (!stacked && this.#exiting && this.hasCustomState('stacked')) return;
    super.applyLayout(flexible, stacked);
  }

  /** Closing with the focus inside: it goes back to where it was, else to a pane of the view, never to the page. */
  #focusOut(): void {
    const active = (this.getRootNode() as Document | ShadowRoot).activeElement;
    const invoker = this.#invoker;
    this.#invoker = undefined;
    if (!active || !this.contains(active)) return;
    if (invoker?.isConnected && !this.contains(invoker) && !invoker.closest('[inert]') && invoker instanceof HTMLElement) {
      invoker.focus();
      return;
    }
    const panes = [...(this.parentElement?.children ?? [])].filter((child): child is GlassPaneBase => child !== this && child instanceof GlassPaneBase);
    panes.reverse().find((pane) => !pane.hasAttribute('data-compact-hidden'))?.focusContent();
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (!this.#started) this.#closed = !this.open;
    else if (this.open) this.#closed = false;
    this.setCustomState('closed', this.#closed);
    this.#setClosedInert(this.#closed);
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    const first = !this.#started;
    this.#started = true;
    if (first || !changed.has('open')) return;
    const was = changed.get('open') as boolean | undefined;
    if (was === undefined || was === this.open) return;
    if (this.open) this.#rememberInvoker();
    // The way out is measured before the view reacts to `toggle` (it may un-stack): the exit leaves the way it came in.
    const leave = this.open ? undefined : this.#travel();
    // The view un-stacks on `toggle`; the inspector holds its `stacked` state until the exit has ended.
    if (leave) this.#exiting = true;
    this.dispatchEvent(new ToggleEvent('toggle', { oldState: was ? 'open' : 'closed', newState: this.open ? 'open' : 'closed' }));
    if (leave) {
      // After `toggle` too: the view has shown the panes again by now, so the focus can go back into one of them.
      this.#focusOut();
      void this.#exit(leave);
    } else {
      void this.#enter();
      void this.#focusIn();
    }
  }

  /** The distance the column or the overlay travels, and the axis. */
  #travel(): { channel: 'x' | 'y'; distance: number } {
    if (this.hasCustomState('stacked')) {
      return { channel: 'y', distance: Math.max(this.getBoundingClientRect().height, this.offsetHeight, 1) };
    }
    const rtl = getComputedStyle(this).direction === 'rtl';
    return { channel: 'x', distance: (rtl ? -1 : 1) * this.resolvedWidth };
  }

  /** Puts the channels of the other size class back to rest, so a run in one never leaves the inspector shifted by the other. */
  #resetOtherAxis(channel: 'x' | 'y'): void {
    if (channel === 'y') this.motionController.track({ x: 0, [REVEAL]: 1 });
    else this.motionController.track({ y: 0 });
  }

  async #enter(): Promise<void> {
    const run = ++this.#run;
    this.#exiting = false;
    this.applyLayout(false, this.#viewStacked);
    // Opening can make the view stack (toggle is handled by the view just before): the overlay comes in from below, not from the side.
    await this.updateComplete;
    if (run !== this.#run) return;
    const { channel, distance } = this.#travel();
    this.#resetOtherAxis(channel);
    this.setCustomState('revealing', true);
    const from = { [channel]: distance, opacity: 0, ...(channel === 'x' ? { [REVEAL]: 0 } : {}) };
    const to = { [channel]: 0, opacity: 1, ...(channel === 'x' ? { [REVEAL]: 1 } : {}) };
    await this.motionController.run('enter', to, { from });
    if (run === this.#run) this.setCustomState('revealing', false);
  }

  async #exit({ channel, distance }: { channel: 'x' | 'y'; distance: number }): Promise<void> {
    const run = ++this.#run;
    this.#exiting = true;
    this.#resetOtherAxis(channel);
    this.setCustomState('revealing', true);
    const to = { [channel]: distance, opacity: 0, ...(channel === 'x' ? { [REVEAL]: 0 } : {}) };
    await this.motionController.run('exit', to);
    // A newer run (opened again, or closed and opened) owns the state now.
    if (run !== this.#run || this.open) return;
    this.#closed = true;
    this.setCustomState('revealing', false);
    this.setCustomState('closed', true);
    this.#setClosedInert(true);
    this.#exiting = false;
    this.applyLayout(false, this.#viewStacked);
  }

  protected override renderPane(content: TemplateResult): TemplateResult {
    return html`<aside part="base" id=${PANE_ELEMENT_ID}>${content}</aside>`;
  }
}
