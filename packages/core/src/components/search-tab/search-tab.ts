import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassTabItemBase, findTabOwner, type GlassTabOwner } from '../../bases/tab-item-base';
import { devWarn } from '../../config/dev';
import { tablerSearch } from '../../icons/tabler.generated';
import { isComposing } from '../../interaction/key-map';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { GlassBadge } from '../badge/badge';
import { GlassSurface } from '../surface/surface';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { tabBarItemStyles } from '../tab-bar-item/tab-bar-item.styles';
import { searchTabStyles } from './search-tab.styles';

/** The motion channel the morph writes: the tab bar (or the tab itself, standalone) reads it. 0 is the circle, 1 the expanded capsule. */
const EXPAND = '--glass-tab-bar-expand';

/** Opacity the morph starts from when it fades: under Reduce Motion the width jumps and this fade remains. */
const FADE_FROM = 0.4;

/**
 * The search tab (C5-09): a tab that expands into a search field, like the search tab of an iOS 26 tab bar. It extends the
 * tab item base ({@link GlassTabItemBase}), so it is a `role="tab"` of the bar, joins its roving focus and selection, and has
 * the same icon, label and press look. The icon is the Tabler search icon unless the app gives another; the label (the
 * default slot, for example "Search") is the accessible name and is not drawn: the circle shows the icon only.
 *
 * It does not build a field (D: S35-b). The app puts a `glass-search-field` with `slot="field"` inside it and listens to that
 * field's own events; the tab fires no event of its own (P6), re-dispatches nothing and is not form-associated. The field
 * sits in a native `<search part="search">` in the shadow root. While the tab is collapsed that box is `hidden`, so the field
 * is not tabbable and is not in the accessibility tree. `href` is ignored with a development warning.
 *
 * Put it in a `glass-tab-bar` with `slot="search"` (D: S35-d, P19 `Tab(role: .search)`): the bar draws it as its own glass
 * circle at the inline end, apart from the capsule of the other tabs, and it stays a tab of the bar's tablist. In the
 * default slot it works as a plain last item and a development build warns. Standalone, outside any bar, it draws its own
 * glass circle, expands in place on a click and collapses on Esc. With no tab list around it, it is a `button` and a tab stop
 * itself (a tab needs a tablist), and Esc leaves the focus on it.
 *
 * **Expand (D: S35-e).** The arrow keys move focus onto the search tab but never select or expand it, also with
 * `activation="automatic"`. A click or tap, Enter or Space selects it (the bar fires `input` then `change` as for any tab) and
 * expands it. Setting `expanded` from code selects it without an event.
 *
 * **Expanded (D: S35-c).** The bar shows the previous tab as the compact capsule at the inline start, the search tab becomes
 * a capsule that fills the rest, and the field inside it gets the focus. The scroll minimise of the bar does not act while it
 * is expanded, and expanding a minimised bar restores it first. With `keep-tabs` (D: S35-h) the other tabs keep their size
 * and the search capsule takes the free space.
 *
 * **Roles while expanded (accessibility).** A field may not sit inside a tab, so an expanded search tab is no tab. The tab
 * has no role then (its shadow `<search>` landmark holds the field), it is not a tab stop (Tab goes from the previous tab to
 * the field) and it has no `aria-selected`. In the default mode the bar is no tab list either: its box is a named
 * `group` and the compact previous tab is a `button` (same name, it collapses the search). With `keep-tabs` the other tabs stay
 * tabs in a tab list of their own and the search tab sits beside it. Collapsing restores the tab list and the tab roles. The
 * focus never moves because of a role change.
 *
 * **Collapse (D: S35-f).** A click, tap, Enter or Space on the compact previous tab, or Esc in the field when it is empty
 * (the first Esc clears the text, D: S25-e), collapses it and selects the previous tab again (the bar fires `input` then
 * `change`). `expanded = false` from code does the same without events. If the focus was inside the search tab it moves to
 * that tab. With `keep-tabs`, selecting any other tab collapses it too. Esc during IME composition does nothing.
 *
 * Motion (D: S35-g, Q12): the `morph` key (`spring.smooth`) moves the width. Under Reduce Motion the width jumps and the tab
 * fades instead. A live change of the motion setting is respected on the next run.
 *
 * @example
 * // <glass-tab-bar aria-label="Sections">
 * //   <glass-tab-bar-item value="home">Home</glass-tab-bar-item>
 * //   <glass-tab-bar-item value="library">Library</glass-tab-bar-item>
 * //   <glass-search-tab slot="search" value="search">
 * //     Search
 * //     <glass-search-field slot="field" aria-label="Search" clear-label="Clear search"></glass-search-field>
 * //   </glass-search-tab>
 * // </glass-tab-bar>
 *
 * @tagname glass-search-tab
 *
 * @slot - The label. It names the tab for assistive technology and is not drawn.
 * @slot icon - An icon, replacing the Tabler search icon.
 * @slot field - A `glass-search-field`, shown while the tab is expanded.
 *
 * @csspart base - The box of the tab: the icon, the selected capsule, the press scale and the focus ring.
 * @csspart icon - The wrapper of the icon and its badge.
 * @csspart label - The wrapper of the label.
 * @csspart search - The `<search>` box that holds the field (hidden while the tab is collapsed).
 * @csspart surface - The glass circle of a standalone search tab (inside a bar, the bar draws it).
 *
 * @cssprop {<length>} [--glass-search-tab-inline-size=100%] - Width of a standalone search tab when it is expanded.
 *
 * @cssstate expanded - The tab is expanded: the field shows.
 * @cssstate keep-tabs - The tab keeps the other tabs at their size when it expands.
 * @cssstate standalone - The tab is not in a tab bar.
 * @cssstate selected - The tab is the selected one.
 * @cssstate pressed - A pointer or key is pressing the tab.
 * @cssstate disabled - The tab is disabled.
 * @cssstate focus-ring-apple - The Apple focus ring is on (the `focusRing` setting).
 * @cssstate platform-ios - The resolved platform is iOS.
 * @cssstate platform-macos - The resolved platform is macOS.
 */
export class GlassSearchTab extends GlassTabItemBase {
  static tagName = 'glass-search-tab';

  /** @internal The elements the template uses. `define(GlassSearchTab)` registers them first (G26-e). */
  static override dependencies = [GlassTablerIcon, GlassBadge, GlassSurface];

  static override styles = [tabBarItemStyles, searchTabStyles];

  /**
   * `press` and `state` are the item's own. `morph` is the change between the circle and the expanded capsule: the width
   * follows the progress channel (a movement, so it jumps under Reduce Motion, where the tab fades instead).
   */
  static override motion: MotionMap = {
    press: { token: 'spring.snappy' },
    state: { token: 'fade' },
    morph: { token: 'spring.smooth', movement: [EXPAND] },
  };

  readonly #motion = new MotionController(this);
  #first = false;
  #pendingMorph = false;
  #runs = 0;
  #warnedSlot = false;
  #warnedHref = false;
  #keepChanged = false;
  #refocus = false;
  /** The element the last morph wrote its channel on: the bar, or the tab itself. */
  #target: HTMLElement | null = null;

  constructor() {
    super();
    this.addEventListener('click', this.#onClick);
    this.addEventListener('keydown', this.#onKeyDown);
  }

  /** The tab is expanded: the field shows and has the focus. Selecting the tab from code expands nothing; setting this selects the tab in its bar. */
  @property({ type: Boolean, reflect: true })
  accessor expanded = false;

  /** When it expands, the other tabs keep their size and the search tab grows into the free space of the bar (no compact capsule of the previous tab). */
  @property({ type: Boolean, reflect: true, attribute: 'keep-tabs' })
  accessor keepTabs = false;

  /** @internal Tells the tab bar this is a search tab: the arrow keys do not select it and a drag across the bar skips it. */
  get isSearchTab(): boolean {
    return true;
  }

  /** @internal The bar calls it after the user selected the tab (or pressed it while it was already selected): it expands. */
  override _userSelected(): void {
    if (!this.disabled) this.expanded = true;
  }

  /** The `glass-search-field` (or any element) the app put in the `field` slot. */
  get #field(): (HTMLElement & { value?: string }) | null {
    return this.querySelector<HTMLElement & { value?: string }>(':scope > [slot="field"]');
  }

  get #owner(): GlassTabOwner | null {
    return findTabOwner(this);
  }

  /** True when the field holds no text (or there is no field). */
  get #fieldEmpty(): boolean {
    const value = this.#field?.value;
    return value === undefined || value === null || value === '';
  }

  /** Esc in an empty field collapses the tab; a click or Enter and Space outside a bar expand it in place. */
  readonly #onKeyDown = (event: KeyboardEvent): void => {
    // An IME composition owns its Esc (it cancels the composition); a key some other handler took is not ours.
    if (event.defaultPrevented || isComposing(event)) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === 'Escape') {
      // The field clears its text on the first Esc and stops the event; one that reaches the tab found nothing to clear.
      if (!this.expanded || !this.#fieldEmpty) return;
      event.preventDefault();
      // The bar is not closed by it either (a dialog around it, for example).
      event.stopPropagation();
      this.#collapseByUser();
    } else if ((event.key === 'Enter' || event.key === ' ') && !this.#owner && !this.expanded && event.target === this && !this.disabled) {
      event.preventDefault();
      this.expanded = true;
    }
  };

  readonly #onClick = (event: MouseEvent): void => {
    // In a bar the bar selects the tab and calls `_userSelected`. Standalone the tab expands in place.
    if (this.#owner || event.defaultPrevented || this.expanded || this.disabled) return;
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    this.expanded = true;
  };

  #collapseByUser(): void {
    const owner = this.#owner;
    if (owner?.tabSearch) owner.tabSearch(this, 'user-collapse');
    else this.expanded = false;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    const owner = this.#owner;
    // Outside the `search` slot the bar draws it as a plain item: it works, but the circle of Apple's search tab is lost.
    if (owner && this.slot !== 'search' && !this.#warnedSlot) {
      this.#warnedSlot = true;
      devWarn('<glass-search-tab> in the default slot of a <glass-tab-bar> is a plain last item. Use slot="search" for the search circle.');
    }
    // Moved in the DOM (or inside a bar that was moved) while expanded: the disconnect gave back the roles and cleared the width
    // channel, so both are set again. A search tab that has not rendered yet has nothing to restore.
    if (this.hasUpdated) {
      this.requestUpdate();
      if (this.expanded) this.#restore(owner);
      // The morph that was running was cut off by the move (its end never comes): the bar must not stay "morphing" (it clips its overflow).
      owner?.tabSearch?.(this, 'settled');
    }
  }

  /** The bar was found (or found again) while the tab is expanded: it is told, and the width channel moves to it. */
  #restore(owner: GlassTabOwner | null): void {
    owner?.tabSearch?.(this, 'restore');
    const target = (owner as unknown as HTMLElement | null) ?? this;
    // The channel a standalone tab wrote on itself does not stay when the bar takes over.
    if (this.#target && this.#target !== target) this.#target.style.removeProperty(EXPAND);
    this.#target = target;
    if (!this.keepTabs) target.style.setProperty(EXPAND, '1');
  }

  /** @internal The bar was defined after this tab (it was drawn as a standalone one): an expanded tab is reported to the bar now. */
  override _ownerChanged(): void {
    super._ownerChanged();
    const owner = this.#owner;
    if (owner && this.hasUpdated && this.expanded) this.#restore(owner);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    // Removed while expanded: the channel it wrote must not leave the bar compact.
    this.#runs++;
    this.#target?.style.removeProperty(EXPAND);
    this.#target = null;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    // The default icon: set in the first update so an `icon` the app set before the element upgraded is kept.
    this.icon ??= tablerSearch;
    if (this.href) {
      if (!this.#warnedHref) {
        this.#warnedHref = true;
        devWarn('<glass-search-tab> has no href: it is ignored.');
      }
      this.href = '';
    }
    this.setCustomState('expanded', this.expanded === true);
    this.setCustomState('keep-tabs', this.keepTabs === true);
    this.setCustomState('standalone', this.#owner === null);
    // Expanded it only holds the field and is no tab (a control may not sit inside a tab). In a bar the bar sets the roles.
    // Standalone there is no tab list, so it is a button (a tab needs a tablist), and it is a tab stop itself.
    if (this.#owner === null) {
      this._setRole(this.expanded ? 'none' : 'button');
      this.tabIndex = this.expanded || this.disabled ? -1 : 0;
    }
    // `keep-tabs` changed while expanded: the bar and the width channel follow.
    if (changed.has('keepTabs') && this.expanded && this.hasUpdated && !changed.has('expanded')) {
      this.#owner?.tabSearch?.(this, 'options');
      this.#keepChanged = true;
    }
    if (!changed.has('expanded')) return;
    const before = changed.get('expanded') as boolean | undefined;
    // The first render only tells the bar and the styles where the tab is: nothing animates and nothing takes the focus.
    this.#first = before === undefined;
    if (this.#first && !this.expanded) return;
    // The bar is told here and not in `updated`: it selects (or unselects) this tab, which would schedule one more update of it.
    // The focus is read before the field is hidden and loses it; the bar moves it to the tab it returns to.
    if (this.expanded) {
      this.#owner?.tabSearch?.(this, 'expanded');
    } else {
      const hadFocus = this.matches(':focus-within');
      this.#owner?.tabSearch?.(this, 'collapsed', hadFocus);
      // Standalone nobody else takes the focus: it stays on the tab itself instead of falling to the page.
      this.#refocus = hadFocus && this.#owner === null;
    }
    this.#pendingMorph = true;
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (this.#keepChanged) {
      this.#keepChanged = false;
      const target = (this.#owner as unknown as HTMLElement | null) ?? this;
      this.#target = target;
      if (this.keepTabs) target.style.removeProperty(EXPAND);
      else target.style.setProperty(EXPAND, '1');
    }
    if (this.#refocus) {
      this.#refocus = false;
      this.focus();
    }
    if (!this.#pendingMorph) return;
    this.#pendingMorph = false;
    this.#animate(this.#first ? undefined : this.expanded ? 1 : 0);
    // Focus into the field once it is shown (not on the first render, which only restores a state).
    if (this.expanded && !this.#first) this.#field?.focus();
  }

  /** Moves the progress to the new state with the `morph` animation (at once when `to` is `undefined` or the first render). */
  #animate(to: 0 | 1 | undefined): void {
    const owner = this.#owner;
    const target = (owner as unknown as HTMLElement | null) ?? this;
    this.#target = target;
    const end = this.expanded ? 1 : 0;
    const run = ++this.#runs;
    const done = (): void => {
      if (run === this.#runs) owner?.tabSearch?.(this, 'settled');
    };
    if (to === undefined) {
      this.#motion.stop();
      if (!this.keepTabs) target.style.setProperty(EXPAND, String(end));
      done();
      return;
    }
    // keep-tabs: the layout changes at once (the tabs keep their size), so only the capsule fades in.
    const from = this.#motion.current(EXPAND, target) ?? (end === 1 ? 0 : 1);
    const moved = this.keepTabs ? Promise.resolve(true) : this.#motion.run('morph', { [EXPAND]: end }, { target, from: { [EXPAND]: from } });
    if (this.keepTabs) target.style.removeProperty(EXPAND);
    // Reduce Motion: the width jumps, so the tab fades in its new shape instead.
    const fades = this.keepTabs || this.#motion.modeFor('morph') === 'reduced';
    const faded = fades ? this.#motion.run('morph', { opacity: 1 }, { target: this, from: { opacity: FADE_FROM } }) : Promise.resolve(true);
    void Promise.all([moved, faded]).then(done);
  }

  protected override render(): TemplateResult {
    // A standalone tab draws its own glass circle; in a bar the bar draws it behind the slot.
    const surface = this.#owner === null ? html`<glass-surface class="surface" part="surface" radius="capsule"></glass-surface>` : nothing;
    return html`${surface}${super.render()}<search class="search" part="search" ?hidden=${!this.expanded}><slot name="field"></slot></search>`;
  }
}
