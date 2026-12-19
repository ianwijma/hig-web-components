import { css, html, nothing, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { GlassLabelController } from '../a11y/label';
import { GlassElement } from '../glass-element';
import { FocusRingController, focusRingStyles } from '../interaction/focus-ring';
import { MotionController } from '../motion/motion-controller';
import type { MotionMap } from '../motion/motion-map';

/** The motion channel that holds the height of the content while it opens or closes (px, without a unit). */
const HEIGHT = '--glass-disclosure-height';

/** The connected disclosures. Created on first use, not at import (D: Q24). */
let connected: Set<GlassDisclosureBase> | undefined;

function registry(): Set<GlassDisclosureBase> {
  return (connected ??= new Set());
}

/**
 * Base class of the disclosure tags (B5): `glass-disclosure-group`, `glass-disclosure-button` and, through them,
 * `glass-accordion`. It is abstract and has no tag.
 *
 * It renders one real `<details part="base">` with a `<summary part="summary">` and a `<div part="content">` that holds the
 * default slot. A subclass supplies what is inside the summary (`renderSummary()`) and its look. Enter and Space on the
 * summary, `aria-expanded` and the focus order are the browser's (APG Disclosure pattern).
 *
 * - `open` is the state, two-way with the inner `<details>`: a click or key on the summary sets it, and so does the
 *   browser (find in page opens a closed `<details>`). Setting it from code opens or closes.
 * - `name` mirrors the native `<details name>`: at most one disclosure with the same name is open, among the ones in the
 *   same tree (the same root node). Details in different shadow roots do not group natively, so the base does it:
 *   opening one closes the others with that name, and an open disclosure that is reconnected, or gets a name, while another
 *   one with that name is open closes itself (the native rule: the incoming one closes). Two that are open at the first
 *   render leave the earlier one open. The name is also set on the inner details.
 * - `toggle` of the inner `<details>` is dispatched again on the host as a `ToggleEvent` (`oldState`, `newState`; it does
 *   not bubble, like the one of the dialog base), because the native one stops at the shadow root. It comes after the
 *   content opened, and after the close motion has ended.
 * - Motion (Q12): the content opens and closes with an animated height (JS, because `interpolate-size` is Chromium only)
 *   and a fade, with the `state` entry of the motion map. A close keeps the `<details>` open until the motion ends, so the
 *   content never jumps away. Under Reduce Motion the height does not move and the content only fades; `motion="none"` is
 *   instant. A disclosure that is open when it first renders does not animate.
 *
 * A subclass adds the styles of the base to its own: `static styles = [GlassDisclosureBase.styles, ownStyles]`, and
 * extends `static motion` when it has more keys.
 *
 * @cssstate open - The disclosure is open (true from the start of the open motion, false from the start of the close motion).
 * @cssstate focus-ring-apple - The `focusRing` setting is `apple`: the Apple focus ring replaces the browser's.
 *
 * @csspart base - The native `<details>`.
 * @csspart summary - The native `<summary>`.
 * @csspart content - The wrapper of the revealed content.
 * A subclass may add an `accessory` slot with `renderAccessory()`: it is rendered before the `<details>` (outside it, so it stays visible when closed; Tab order: accessory, summary, content), so interactive
 * content in it is not flattened into the summary button (S18-r).
 *
 * @slot - The content that is shown while the disclosure is open.
 *
 * @attr {boolean} open - The disclosure is open. Two-way with the inner `<details>`.
 * @attr {string} name - Group name. At most one open disclosure per name in the same tree, like `<details name>`.
 * @attr {string} aria-label - The accessible name of the summary (wins over any other name).
 * @attr {string} aria-labelledby - Id of the element that names the summary.
 * @attr {string} aria-describedby - Id of the element that describes the summary.
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 *
 * @fires toggle - After the disclosure opened or closed (after the close motion). `ToggleEvent`. Native event, dispatched again on the host.
 */
export abstract class GlassDisclosureBase extends GlassElement {
  /**
   * `state` is the height and fade of the content. The height is movement: Reduce Motion makes it jump, so the base runs
   * only the fade then. `enter` and `exit` are not used: one entry serves both directions.
   */
  static motion: MotionMap = { state: { token: 'spring.smooth', movement: [HEIGHT] } };

  static override styles: CSSResultGroup = [
    focusRingStyles,
    css`
      :host {
        display: block;
        box-sizing: border-box;
        -webkit-tap-highlight-color: transparent;
      }
      :host([hidden]) {
        display: none;
      }
      [part='base'] {
        display: block;
      }
      /* The summary is a flex row (no marker); the subclass lays out its parts. */
      [part='summary'] {
        display: flex;
        align-items: center;
        cursor: pointer;
        list-style: none;
        touch-action: manipulation;
        user-select: none;
        -webkit-user-select: none;
      }
      [part='summary']::-webkit-details-marker {
        display: none;
      }
      [part='summary']::marker {
        content: '';
      }
      [part='content'] {
        box-sizing: border-box;
      }
      /* While the content opens or closes its height is the motion channel (px without a unit) and the overflow is cut. */
      [part='content'][data-animating] {
        overflow: hidden;
        /* glass-allow-value: the motion channel is a plain number (px); 1px only gives it its unit */
        block-size: calc(var(--glass-disclosure-height, 0) * 1px);
      }
    `,
  ];

  /** The motion controller. Protected: a public `motion` would shadow the `motion` setting. */
  protected readonly motionController = new MotionController(this);

  /** The disclosure is open. Two-way with the inner `<details>`. */
  @property({ type: Boolean, reflect: true })
  accessor open = false;

  /** Group name: at most one open disclosure with the same name in the same tree, like `<details name>`. */
  @property({ reflect: true })
  // Lit sets `null` when the attribute is removed: every read only tests it for truthiness, so null means "no name".
  accessor name = '';

  /** Whether the inner `<details>` got its first state (that one does not animate). */
  #synced = false;
  /** Counts the open and close runs: a run that ended after a newer one began does nothing more. */
  #run = 0;

  constructor() {
    super();
    // The controller adds itself to the host; nothing needs to hold it.
    new FocusRingController(this, {
      onChange: (style) => this.setCustomState('focus-ring-apple', style === 'apple'),
    });
    // `aria-label`, `aria-labelledby` and `aria-describedby` of the host name and describe the summary (G14).
    new GlassLabelController(this, () => this.renderRoot?.querySelector('summary'), { fallbackName: () => this.ownLabel });
  }

  /** The component's own accessible name for the summary, used when the host gives none. `null` for none. */
  protected get ownLabel(): string | null {
    return null;
  }

  /** The content of the `<summary>`: the triangle and the label of a group, the chevron button of a disclosure button. */
  protected abstract renderSummary(): TemplateResult;

  override connectedCallback(): void {
    super.connectedCallback();
    registry().add(this);
    // A pure reconnect (moved into a group): willUpdate does not run, so the join is checked here.
    if (this.hasUpdated && this.open && this.#peers().some((other) => other.open)) this.open = false;
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    registry().delete(this);
  }

  /** The other connected disclosures with the same name in the same tree. */
  #peers(): GlassDisclosureBase[] {
    if (!this.name) return [];
    const root = this.getRootNode();
    return [...registry()].filter((other) => other !== this && other.name === this.name && other.getRootNode() === root);
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('open', this.open);
    if (!this.open || !this.name || !(changed.has('open') || changed.has('name'))) return;
    const peers = this.#peers().filter((other) => other.open);
    if (peers.length === 0) return;
    if (this.hasUpdated && changed.has('open') && !changed.has('name')) {
      // Opened by the user or the code: the others close (native rule).
      for (const other of peers) other.open = false;
    } else if (this.hasUpdated) {
      // Joined the group (renamed): an open one is already there, the incoming one closes (native rule).
      this.open = false;
    } else if (peers.some((other) => (other.compareDocumentPosition(this) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0)) {
      // Connected or renamed next to an open one that comes first: the later one closes (native rule).
      this.open = false;
    }
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    const details = this.renderRoot.querySelector('details');
    const content = this.renderRoot.querySelector<HTMLElement>('[part="content"]');
    if (!details || !content) return;
    if (!this.#synced) {
      this.#synced = true;
      details.open = this.open;
      return;
    }
    if (changed.has('open')) void (this.open ? this.#expand(details, content) : this.#collapse(details, content));
  }

  /** Opens the details and runs the height and the fade up. */
  async #expand(details: HTMLDetailsElement, content: HTMLElement): Promise<void> {
    const run = ++this.#run;
    const reduced = this.motionController.modeFor('state') === 'reduced';
    const wasRunning = this.motionController.isRunning('state');
    details.open = true;
    if (reduced) {
      // Reduce Motion: no height, only the fade.
      content.removeAttribute('data-animating');
      const finished = await this.motionController.run('state', { opacity: 1 }, { target: content, ...(wasRunning ? {} : { from: { opacity: 0 } }) });
      if (finished && run === this.#run) this.motionController.track({ opacity: 1 }, { target: content });
      return;
    }
    const height = content.scrollHeight;
    content.setAttribute('data-animating', '');
    const from = wasRunning ? {} : { [HEIGHT]: 0, opacity: 0 };
    const finished = await this.motionController.run('state', { [HEIGHT]: height, opacity: 1 }, { target: content, from });
    // Settle when this is still the newest run, also when the motion was cut short (disconnect, motion="none").
    if (run === this.#run) {
      content.removeAttribute('data-animating');
      if (!finished) this.motionController.track({ opacity: 1 }, { target: content });
    }
  }

  /** Runs the height and the fade down, then closes the details. */
  async #collapse(details: HTMLDetailsElement, content: HTMLElement): Promise<void> {
    const run = ++this.#run;
    const reduced = this.motionController.modeFor('state') === 'reduced';
    const wasRunning = this.motionController.isRunning('state');
    let finished: boolean;
    if (reduced) {
      content.removeAttribute('data-animating');
      finished = await this.motionController.run('state', { opacity: 0 }, { target: content, ...(wasRunning ? {} : { from: { opacity: 1 } }) });
    } else {
      const height = wasRunning ? this.motionController.current(HEIGHT, content) ?? content.scrollHeight : content.scrollHeight;
      content.setAttribute('data-animating', '');
      finished = await this.motionController.run('state', { [HEIGHT]: 0, opacity: 0 }, { target: content, from: wasRunning ? {} : { [HEIGHT]: height, opacity: 1 } });
    }
    // A newer run owns the state. Otherwise settle, also when the motion was cut short (disconnect, motion="none").
    if (run !== this.#run) return;
    // The motion ended: the details closes (its `toggle` follows) and the content is whole again for the next open.
    details.open = false;
    content.removeAttribute('data-animating');
    this.motionController.track({ opacity: 1, [HEIGHT]: 0 }, { target: content });
  }

  /** A click on the summary (mouse, Enter or Space) toggles `open` here, so a close can run its motion before the details closes. */
  readonly #onSummaryClick = (event: Event): void => {
    // Interactive content does not live in the summary (it goes in the `accessory` slot, outside), so every click here toggles.
    event.preventDefault();
    this.open = !this.open;
  };

  /** The native `toggle` of the details, dispatched again on the host. A change the browser made (find in page) is taken over. */
  readonly #onToggle = (event: Event): void => {
    const details = event.currentTarget as HTMLDetailsElement;
    const newState = (event as Partial<ToggleEvent>).newState ?? (details.open ? 'open' : 'closed');
    const oldState = (event as Partial<ToggleEvent>).oldState ?? (newState === 'open' ? 'closed' : 'open');
    // The browser opened or closed the details itself (find in page): the host follows. Our own close keeps the details open until its motion ends.
    if (details.open !== this.open && !(this.motionController.isRunning('state') && !this.open)) this.open = details.open;
    this.dispatchEvent(new ToggleEvent('toggle', { oldState, newState }));
  };

  protected override render(): TemplateResult {
    // The accessory comes before the details in the DOM: the content of a native `<details>` is hidden when it is closed, so
    // an accessory inside it would vanish, and one after it would come after the content controls in the Tab order.
    // Tab order: accessory, summary, content (the accessory is placed at the trailing edge of the header row by CSS).
    // A parent that is a tree (the sidebar) turns the disclosure into a tree item: the summary is the `treeitem`, the content its
    // `group`, and the `<details>` has no role of its own. The presentation and the motion are the same.
    const level = this.#treeLevel;
    const tree = level !== null;
    return html`${this.renderAccessory()}<details part="base" role=${ifDefined(tree ? 'none' : undefined)} name=${ifDefined(this.name || undefined)} @toggle=${this.#onToggle}>
      <summary
        part="summary"
        role=${ifDefined(tree ? 'treeitem' : undefined)}
        aria-level=${ifDefined(tree ? String(level) : undefined)}
        aria-expanded=${ifDefined(tree ? String(this.open) : undefined)}
        aria-owns=${ifDefined(tree ? 'tree-group' : undefined)}
        @click=${this.#onSummaryClick}
      >${this.renderSummary()}</summary>
      <div part="content" id=${ifDefined(tree ? 'tree-group' : undefined)} role=${ifDefined(tree ? 'group' : undefined)}><div class="inner"><slot></slot></div></div>
    </details>`;
  }

  /** The level of the disclosure in a tree, or `null` when it is a plain disclosure. */
  #treeLevel: number | null = null;

  /**
   * Hook for a parent that is a tree (`glass-sidebar`, S37): `level` (1 or more) turns the disclosure into a tree item. The summary
   * gets `role="treeitem"`, `aria-level` and `aria-expanded` (kept in step with `open`), the content gets `role="group"` (owned by the summary with
   * `aria-owns`) and the `<details>` gets no role. `null` puts the normal disclosure back. The look and the motion do not change. Not part of the API for apps.
   *
   * @internal
   */
  _setTreeItem(level: number | null): void {
    if (level === this.#treeLevel) return;
    this.#treeLevel = level;
    this.requestUpdate();
  }

  /**
   * The summary element in the shadow root, once it has rendered. A tree moves the focus between these. Not part of the API for apps.
   *
   * @internal
   */
  get summaryElement(): HTMLElement | null {
    return this.renderRoot?.querySelector<HTMLElement>('summary') ?? null;
  }

  /** Content beside the summary, outside it (a trailing `accessory` slot), before the details in the DOM. Nothing by default. */
  protected renderAccessory(): TemplateResult | typeof nothing {
    return nothing;
  }
}
