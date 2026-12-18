import { html, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { devWarn } from '../../config/dev';
import { GlassElement } from '../../glass-element';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { NavigationStack, type NavigationChange } from '../../navigation/navigation-stack';
import { GlassInspector } from '../inspector/inspector';
import { GlassSplitPane } from '../split-pane/split-pane';
import { splitViewStyles } from './split-view.styles';

/**
 * Two or three columns side by side, with an optional inspector at the trailing end (C5-13), like SwiftUI's
 * `NavigationSplitView` with an `inspector`. Put `glass-split-pane` elements and, last, one `glass-inspector` in it. In
 * compact width (below 640 px, the horizontal size class of G17) it collapses to a navigation stack that shows one pane.
 *
 * It has no native element in its shadow root (D: Q18): HTML has no element for a split layout, and the panes carry the
 * semantics (`<section>`, `<aside>`). The view is a plain flex container with a default slot; it has no role. It is not
 * form-associated and fires no event of its own (S36-e); the stack fires what `NavigationStack` fires (G18).
 *
 * Regular width: one row, the panes in the order of the source. Every split pane but the last has the width of its `width`
 * attribute (between its `min-width` and `max-width`; the user drags the divider or uses the arrow keys) and the last
 * one fills the rest. The inspector sits at the trailing end at its own width while it is `open`.
 *
 * Compact width (S36-a): the view shows one pane at full width, named by `compact-pane` (the `name` of a split pane;
 * empty or unknown: the last pane). The other panes are `display: none` and `inert`, and there are no dividers. When
 * `compact-pane` changes, the new pane enters like a navigation push (a later pane) or pop (an earlier one) of a
 * `NavigationStack`: it slides in from the trailing or leading edge, fades under Reduce Motion, and appears at once with
 * motion off. A swipe from the leading edge, Alt+ArrowLeft and Meta+[ go back to the previous pane and set `compact-pane`.
 * An open inspector is a sheet-like overlay from the bottom (S36-b, see {@link GlassInspector}). Back in regular width every
 * pane shows again with the width it had.
 *
 * The stack writes browser history entries (a push per pane step) with the Navigation API, or `pushState` without it.
 * Where the Navigation API is missing the stack fires `glass-push` and `glass-pop` on the view (declared on
 * `NavigationStack`, G18); the view adds no event.
 *
 * @example
 * // <glass-split-view style="block-size: 24rem" compact-pane="detail">
 * //   <glass-split-pane name="sidebar" label="Folders">…</glass-split-pane>
 * //   <glass-split-pane name="detail" label="Message">…</glass-split-pane>
 * //   <glass-inspector label="Details" open>…</glass-inspector>
 * // </glass-split-view>
 *
 * @tagname glass-split-view
 *
 * @slot - The `glass-split-pane` elements and the `glass-inspector`.
 *
 * @cssstate size-class-horizontal-compact - The view is in compact width: it shows one pane.
 *
 * @attr {string} compact-pane - The `name` of the split pane to show in compact width. Empty or no match: the last pane.
 */
export class GlassSplitView extends GlassElement {
  static tagName = 'glass-split-view';

  static dependencies = [GlassSplitPane, GlassInspector];

  static override styles = [splitViewStyles];

  /** The pane that enters in compact width slides in and fades; Reduce Motion fades, motion off jumps. */
  static motion: MotionMap = { enter: { token: 'spring.smooth' } };

  /** The `name` of the split pane to show in compact width. Empty or unknown: the last split pane. */
  // Every set counts, also to the same value: it takes the view back to that pane after the user went back to an unnamed one.
  @property({ attribute: 'compact-pane', reflect: true, hasChanged: () => true })
  accessor compactPane = '';

  readonly #motion = new MotionController(this);

  /** The stack of panes: the entry key is the index of the pane. Its depth is only above 1 in compact width. */
  readonly #stack = new NavigationStack(this, {
    root: { key: '0' },
    onNavigate: (change) => this.#onNavigate(change),
    onBackSwipe: (progress, phase) => this.#onBackSwipe(progress, phase),
  });

  #compact = false;
  /** The index of the pane the app or the user asked for. Undefined: resolve `compact-pane`. */
  #want: number | undefined;
  /** The index of the pane that is shown in compact width. */
  #shown = 0;
  #syncing = false;
  /** Whether the next step of the sync animates. */
  #animate = false;
  /** The panes the view hid (`inert`, data attribute): restored when it leaves compact width. */
  readonly #hidden = new Set<HTMLElement>();
  #warnedCount: number | undefined;

  /**
   * The size class states come from the base class and carry the only signal of a size class change. The signal that comes
   * while the element connects is read before the browser has applied the styles and says `compact` for a moment, so the
   * view reads the size class again one microtask later, when it is right.
   */
  protected override setCustomState(name: string, on: boolean): void {
    super.setCustomState(name, on);
    if (name !== 'size-class-horizontal-compact' && name !== 'size-class-horizontal-regular') return;
    // Both states are read again together, so they never disagree.
    queueMicrotask(() => {
      if (!this.isConnected) return;
      const compact = this.horizontalSizeClass === 'compact';
      super.setCustomState('size-class-horizontal-compact', compact);
      super.setCustomState('size-class-horizontal-regular', !compact);
      if (compact === this.#compact) return;
      this.#compact = compact;
      this.#layout();
      this.#sync(false);
    });
  }

  #panes(): GlassSplitPane[] {
    return [...this.children].filter((child): child is GlassSplitPane => child.localName === GlassSplitPane.tagName);
  }

  #inspectors(): GlassInspector[] {
    return [...this.children].filter((child): child is GlassInspector => child.localName === GlassInspector.tagName);
  }

  /** The index of the pane a `compact-pane` value names. The last pane when empty or unknown. */
  #resolve(name: string | null | undefined): number {
    const panes = this.#panes();
    const found = name ? panes.findIndex((pane) => (pane.getAttribute('name') ?? '') === name) : -1;
    return found >= 0 ? found : Math.max(panes.length - 1, 0);
  }

  /** The index of the pane the stack should show now. */
  #target(): number {
    const last = Math.max(this.#panes().length - 1, 0);
    return Math.min(this.#want ?? this.#resolve(this.compactPane), last);
  }

  /** Tells the panes whether they are the last one or stacked, and shows or hides them in compact width. */
  #layout(): void {
    const panes = this.#panes();
    panes.forEach((pane, index) => pane.applyLayout?.(index === panes.length - 1, this.#compact));
    for (const inspector of this.#inspectors()) inspector.applyLayout?.(false, this.#compact);
    // A pane the view hid and that is not a pane any more (or all of them, when leaving compact width) is shown again.
    const show = (pane: HTMLElement): void => {
      pane.removeAttribute('data-compact-hidden');
      pane.inert = false;
      this.#hidden.delete(pane);
    };
    for (const pane of [...this.#hidden]) if (!this.#compact || !panes.includes(pane as GlassSplitPane)) show(pane);
    if (!this.#compact) return;
    const shown = Math.min(this.#shown, Math.max(panes.length - 1, 0));
    panes.forEach((pane, index) => {
      if (index === shown) {
        show(pane);
      } else {
        pane.setAttribute('data-compact-hidden', '');
        pane.inert = true;
        this.#hidden.add(pane);
      }
    });
  }

  /** Brings the stack to the pane that should show (compact width) or back to the root (regular width). */
  #sync(animate: boolean): void {
    this.#animate ||= animate;
    if (!this.isConnected) return;
    // Without a transition the pane is there at once; the stack catches up in the background.
    if (!animate && this.#compact) {
      this.#shown = this.#target();
      this.#layout();
    }
    if (this.#syncing) return;
    void this.#runSync();
  }

  async #runSync(): Promise<void> {
    this.#syncing = true;
    try {
      // The stack moves one step at a time; a bound keeps a stack that does not move from looping.
      for (let steps = 0; steps < 16; steps += 1) {
        const want = this.#compact ? this.#target() : 0;
        const at = this.#stack.depth - 1;
        if (want === at) break;
        // Only the last step is animated; the steps before it only bring the stack closer.
        this.#silent = !(this.#animate && Math.abs(want - at) === 1);
        if (want > at) await this.#stack.push({ key: String(at + 1) });
        else await this.#stack.pop();
      }
    } catch (error) {
      devWarn(`<glass-split-view> could not move its navigation stack: ${String(error)}`);
    } finally {
      this.#syncing = false;
      this.#silent = false;
      this.#animate = false;
      // Whatever the stack did, the view shows the pane that was asked for.
      if (this.#compact && this.#shown !== this.#target()) {
        this.#shown = this.#target();
        this.#layout();
      }
    }
  }

  #silent = false;

  #warnPaneCount(): void {
    const count = this.#panes().length;
    if (this.#warnedCount === count) return;
    this.#warnedCount = count;
    if (count < 2 || count > 3) devWarn(`<glass-split-view> expects two or three <glass-split-pane> children and has ${count}. It renders them anyway.`);
  }

  #onNavigate(change: NavigationChange): void {
    if (!this.#compact) return;
    // The steps that only bring the stack closer to the pane do not show anything.
    if (this.#silent && change.trigger === 'api') return;
    const index = Number(change.to.key);
    this.#shown = index;
    if (change.trigger !== 'api') {
      // The user went back (swipe, keys, the browser): the attribute follows. The panes without a name cannot be referred to.
      this.#want = index;
      const pane = this.#panes()[index];
      const name = pane?.getAttribute('name') ?? '';
      if (name) this.compactPane = name;
      else if (index === this.#panes().length - 1) this.compactPane = '';
      else devWarn('<glass-split-view> went back to a <glass-split-pane> without a name. Give the panes a name so compact-pane can refer to them.');
    }
    this.#layout();
    const pane = this.#panes()[index];
    if (this.#silent || !pane) return;
    const rtl = getComputedStyle(this).direction === 'rtl';
    // A push comes in from the trailing edge, a pop from the leading edge.
    const side = (change.direction === 'push' ? 1 : -1) * (rtl ? -1 : 1);
    void this.#motion.run('enter', { x: 0, opacity: 1 }, { target: pane, from: { x: side * Math.max(pane.offsetWidth, 1), opacity: 0 } });
  }

  /** The back swipe from the leading edge drags the pane along; a cancel springs it back. */
  #onBackSwipe(progress: number, phase: 'move' | 'end' | 'cancel'): void {
    const pane = this.#panes()[this.#shown];
    if (!pane) return;
    const rtl = getComputedStyle(this).direction === 'rtl';
    if (phase === 'move') this.#motion.track({ x: progress * pane.offsetWidth * (rtl ? -1 : 1) }, { target: pane });
    else if (phase === 'cancel') void this.#motion.release({ x: 0 }, undefined, { target: pane });
    else this.#motion.track({ x: 0 }, { target: pane });
  }

  #updatedOnce = false;

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    const first = !this.#updatedOnce;
    this.#updatedOnce = true;
    if (changed.has('compactPane')) {
      // A new value of the attribute wins over where the user went back to. The first value is no change to animate.
      this.#want = undefined;
      if (this.#compact) this.#sync(!first);
    }
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#layout();
  }

  readonly #onSlotChange = (): void => {
    this.#warnPaneCount();
    this.#layout();
    this.#sync(false);
  };

  protected override render(): TemplateResult {
    return html`<slot @slotchange=${this.#onSlotChange}></slot>`;
  }
}
