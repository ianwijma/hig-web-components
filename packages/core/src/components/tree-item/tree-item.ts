import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { GlassRowBase } from '../../bases/row-base';
import type { GlassElementClass } from '../../define';
import type { GlassControlSize } from '../../glass-element';
import { tablerCheck } from '../../icons/tabler';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { GlassDisclosureTriangle } from '../disclosure-triangle/disclosure-triangle';
import { listRowStyles } from '../list-row/list-row.styles';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { treeItemStyles } from './tree-item.styles';

/** The motion channel that holds the height of the items while they open or close (px, without a unit). */
const HEIGHT = '--glass-tree-item-height';

/** The slot an item puts itself in when it is a child of another item. */
const ITEMS_SLOT = 'items';

/** What an item asks of the tree it is in. */
export interface GlassTreeItemOwner {
  /** The size step of the tree: an item without its own `control-size` takes it. */
  readonly resolvedControlSize?: GlassControlSize;
  /** The user clicked the triangle of an item. `deep`: with everything below it (Alt or Option). */
  treeItemToggled?(item: GlassTreeItem, deep: boolean): void;
  /** `expanded` of an item changed, from code or by the user, and is about to be drawn. */
  treeItemExpandedChanged?(item: GlassTreeItem): void;
}

/**
 * One item of a `glass-tree` (C3-09). The items below it are `glass-tree-item` children of it, to any depth. It is a row of the Row
 * base (B5): the title in the default slot, an optional leading icon, a subtitle and a trailing detail, `value`, `selected` and
 * `disabled` are the ones of a list row and are documented on {@link GlassRowBase}. The `accessory` of a row is not drawn.
 *
 * An item with children shows a disclosure triangle before its content and is opened with `expanded`. A click on the triangle opens or
 * closes it (with Alt or Option: with everything below it); the keys are the ones of the tree. Opening and closing fires no event, like
 * the outline view (S16-d): the state is `expanded`, which reflects.
 *
 * Native wrapping (D: Q18) is not possible: HTML has no tree. The role is `treeitem`, on `ElementInternals`, with `aria-level`,
 * `aria-setsize`, `aria-posinset` and, for an item with children, `aria-expanded`. The children sit in a `group` in the shadow tree. The
 * accessible name comes from the content of the item; browsers leave the `group` of the items below it out, as in the APG tree examples.
 *
 * An item that is a child of another item gives itself `slot="items"`: this is how the title and the items below it are told apart.
 *
 * @example
 * // <glass-tree-item value="docs" expanded>Documents
 * //   <glass-tree-item value="notes">Notes</glass-tree-item>
 * // </glass-tree-item>
 *
 * @tagname glass-tree-item
 *
 * @slot items - The items below this one. An item puts itself in this slot, so markup does not name it.
 *
 * @csspart toggle - The slot of the disclosure triangle (also present, empty, in an item without children).
 * @csspart items - The box of the items below this one (the `group`). It is the box that opens and closes.
 *
 * @cssstate expandable - The item has items below it.
 * @cssstate expanded - The item has items below it and they are shown (true from the start of the open motion, false from the start of the close motion).
 */
export class GlassTreeItem extends GlassRowBase {
  static tagName = 'glass-tree-item';

  /** @internal The elements the template uses. `define()` registers them first (G26-e). */
  static override dependencies: readonly GlassElementClass[] = [GlassDisclosureTriangle, GlassTablerIcon];

  static override styles = [listRowStyles, treeItemStyles];

  /** The keys of the row, and `state` for the height and fade of the items (the height is movement: Reduce Motion makes it jump and keeps the fade). */
  static override motion: MotionMap = { ...GlassRowBase.motion, state: { token: 'spring.smooth', movement: [HEIGHT] } };

  /** The items below this one are shown. An item without children keeps it and shows nothing. No event is fired. */
  @property({ type: Boolean, reflect: true })
  accessor expanded = false;

  readonly #itemsMotion = new MotionController(this);
  #expandable = false;
  /** What the box of the items shows now: `undefined` before the first update, which does not animate. */
  #open: boolean | undefined;
  /** Counts the open and close runs: a run that ended after a newer one began does nothing more. */
  #run = 0;
  #level = 1;

  get #tree(): GlassTreeItemOwner | null {
    return this.owner as unknown as GlassTreeItemOwner | null;
  }

  /** The items directly below this one, in order. */
  get items(): readonly GlassTreeItem[] {
    return [...this.children].filter((child): child is GlassTreeItem => child instanceof GlassTreeItem);
  }

  /** The item this one is directly below, or `null` for an item at the top level. */
  get parentItem(): GlassTreeItem | null {
    return this.parentElement instanceof GlassTreeItem ? this.parentElement : null;
  }

  /** The size step in use. An item without its own `control-size` takes the one of its tree. */
  override get resolvedControlSize(): GlassControlSize {
    const own = this.controlSize;
    if (own === 'small' || own === 'medium' || own === 'large') return own;
    return this.#tree?.resolvedControlSize ?? super.resolvedControlSize;
  }

  /** @internal Called by the tree: where the item stands. */
  _setTreePosition(level: number, setSize: number, position: number): void {
    this.internals.ariaLevel = String(level);
    this.internals.ariaSetSize = String(setSize);
    this.internals.ariaPosInSet = String(position);
    if (level === this.#level && this.items.length > 0 === this.#expandable) return;
    this.#level = level;
    this.requestUpdate();
  }

  /** Gives the item the focus. The tree makes it the Tab stop. */
  override focus(options?: FocusOptions): void {
    this._makeFocusable();
    super.focus(options);
  }

  /**
   * @internal An item above the one that is the Tab stop has no `tabindex` (Tab would skip what is inside it), so it takes no focus. This
   * gives it one; once it has the focus the tree sets them all again.
   */
  _makeFocusable(): void {
    if (!this.hasAttribute('tabindex')) this.tabIndex = -1;
  }

  protected override rowRole(_selectable: boolean): string | null {
    return 'treeitem';
  }

  /** A press on an item below this one, or on the triangle, does not press this row. */
  protected override ignorePress(event: PointerEvent): boolean {
    for (const node of event.composedPath()) {
      if (node === this) return false;
      if (node instanceof GlassTreeItem || (node instanceof Element && node.classList.contains('toggle'))) return true;
    }
    return false;
  }

  override connectedCallback(): void {
    // Before the base tells the tree: the value and the name of the item above read which children are its title.
    if (this.parentItem) {
      if (this.slot !== ITEMS_SLOT) this.slot = ITEMS_SLOT;
    } else if (this.slot === ITEMS_SLOT) {
      this.removeAttribute('slot');
    }
    super.connectedCallback();
  }

  readonly #onToggleClick = (event: MouseEvent): void => {
    this.#tree?.treeItemToggled?.(this, event.altKey);
  };

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.#expandable = this.items.length > 0;
    this.setCustomState('expandable', this.#expandable);
    this.setCustomState('expanded', this.#expandable && this.expanded);
    this.internals.ariaExpanded = this.#expandable ? String(this.expanded) : null;
    // The tree moves the focus and the selection out of the items while they can still be seen.
    if (this.hasUpdated && changed.has('expanded')) this.#tree?.treeItemExpandedChanged?.(this);
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    const items = this.renderRoot.querySelector<HTMLElement>('.items');
    if (!items) return;
    const open = this.#expandable && this.expanded;
    if (open === this.#open) return;
    // The first state, and children that came or went, are not an opening: only a change of `expanded` moves.
    const animate = this.#open !== undefined && this.#expandable && changed.has('expanded');
    this.#open = open;
    items.inert = !open;
    if (animate) void (open ? this.#reveal(items) : this.#conceal(items));
    else this.#settle(items, ++this.#run);
  }

  /** The end of a run: the box is as high as its content and shown, or hidden. Nothing when a newer run owns it. */
  #settle(items: HTMLElement, run: number): void {
    if (run !== this.#run) return;
    items.hidden = this.#open !== true;
    items.removeAttribute('data-animating');
    this.#itemsMotion.track({ opacity: 1 }, { target: items });
  }

  async #reveal(items: HTMLElement): Promise<void> {
    const run = ++this.#run;
    const running = this.#itemsMotion.isRunning('state');
    items.hidden = false;
    if (this.#itemsMotion.modeFor('state') === 'reduced') {
      items.removeAttribute('data-animating');
      await this.#itemsMotion.run('state', { opacity: 1 }, { target: items, ...(running ? {} : { from: { opacity: 0 } }) });
    } else {
      const height = items.scrollHeight;
      items.setAttribute('data-animating', '');
      await this.#itemsMotion.run('state', { [HEIGHT]: height, opacity: 1 }, { target: items, ...(running ? {} : { from: { [HEIGHT]: 0, opacity: 0 } }) });
    }
    this.#settle(items, run);
  }

  async #conceal(items: HTMLElement): Promise<void> {
    const run = ++this.#run;
    const running = this.#itemsMotion.isRunning('state');
    if (this.#itemsMotion.modeFor('state') === 'reduced') {
      items.removeAttribute('data-animating');
      await this.#itemsMotion.run('state', { opacity: 0 }, { target: items, ...(running ? {} : { from: { opacity: 1 } }) });
    } else {
      const height = items.scrollHeight;
      items.setAttribute('data-animating', '');
      await this.#itemsMotion.run('state', { [HEIGHT]: 0, opacity: 0 }, { target: items, ...(running ? {} : { from: { [HEIGHT]: height, opacity: 1 } }) });
    }
    this.#settle(items, run);
  }

  protected override render(): TemplateResult {
    // iOS shows the selected item with a trailing accent checkmark, like a list (S13-b).
    const mark =
      this.selected && this.owner?.rowsSelectable && this.resolvedPlatform === 'ios'
        ? html`<glass-tabler-icon class="mark" text-style="body" .icon=${tablerCheck}></glass-tabler-icon>`
        : nothing;
    const toggle = this.#expandable
      ? html`<span class="toggle" part="toggle" aria-hidden="true" @click=${this.#onToggleClick}><glass-disclosure-triangle ?open=${this.expanded}></glass-disclosure-triangle></span>`
      : html`<span class="toggle" part="toggle"></span>`;
    // No white space between the tags: every text node would be one more node to lay out.
    return html`<div class="row" part="row" style=${`--_glass-tree-level: ${this.#level}`}>${toggle}<div class="leading" part="leading"><slot name="leading"></slot></div><div class="main"><div class="content" part="content"><div class="title" part="title"><slot></slot></div><div class="subtitle" part="subtitle"><slot name="subtitle"></slot></div></div><div class="trailing" part="trailing"><slot name="trailing"></slot></div>${mark}</div></div><div class="items" part="items" role=${ifDefined(this.#expandable ? 'group' : undefined)}><slot name="items"></slot></div>`;
  }
}
