import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassLabelController } from '../../a11y/label';
import { GlassToolbarBase } from '../../bases/toolbar-base';
import { devWarn } from '../../config/dev';
import type { GlassElementClass } from '../../define';
import { tablerChevronLeft } from '../../icons/tabler';
import { composedParent, isComposedAncestor } from '../../interaction/composed-tree';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { GlassButton } from '../button/button';
import { GlassIconButton } from '../icon-button/icon-button';
import { GlassMenu } from '../menu/menu';
import { GlassMenuItem } from '../menu-item/menu-item';
import { GlassMenuSection } from '../menu-section/menu-section';
import { GlassSurface } from '../surface/surface';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { navBarStyles } from './nav-bar.styles';

/** When the back button shows: `auto` (in a `glass-nav-stack`, on every screen but the first), `visible` or `hidden`. */
export type GlassNavBarBackButton = 'auto' | 'visible' | 'hidden';

const BACK_BUTTONS: readonly GlassNavBarBackButton[] = ['auto', 'visible', 'hidden'];

/** The part of the collapse after which the large title is gone and the title in the bar shows (the text has left, see the styles). */
const COLLAPSED_AT = 0.8;

/** What the bar uses of the `glass-nav-stack` it sits in. The stack is not imported: an app may use the bar alone (D: Q24). */
interface StackHost extends HTMLElement {
  _addBar(bar: GlassNavBar): () => void;
  _hasBack(bar: GlassNavBar): boolean | undefined;
  _back(bar: GlassNavBar): void;
}

/**
 * The navigation bar of a screen (C5-05): a back button, the title of the screen and items, with a large title that collapses
 * into the bar when the content scrolls. It is the toolbar base (B5, S32) with a title of its own, so the zones, the
 * overflow menu, the roving focus and the scroll state are those of `glass-toolbar`. The bar draws no glass, its items do.
 *
 * Put it first in the element that scrolls (a screen of a `glass-nav-stack`, or the page). It sticks to the top by itself. To lay it
 * over a scroller that does not hold it (a `glass-scroll-view`, which draws its edge effect over its own content), put it beside the
 * scroller in a positioned box and name the scroller with `scroll-target`; the content then needs room at its top for the bar.
 *
 * Title: `heading`. It is one heading for assistive tech (`heading-level`, 1 by default), whichever of the two titles shows.
 * With `large-title` the title is large, below the row, while the content is at its top. It scrolls away with the content and the title
 * in the bar fades in. This is an iOS look: macOS has no large titles, so there the title always sits in the bar (D: S33-c). On iOS a
 * visible centre item takes the place of the title in the bar (S32-t).
 *
 * Back button: a chevron with the accessible name `back-label`. With `back-button="auto"` (default) it shows on every screen of a
 * `glass-nav-stack` but the first, and goes back in that stack. With `visible` it also shows elsewhere, and goes back in the browser
 * history. Its `click` is a native, composed one: a listener that calls `preventDefault()` keeps the bar from going back.
 *
 * Native elements: a `<header>` holds the row (`role="toolbar"`, named by `aria-label` or `aria-labelledby` on the host, else by the
 * heading) and the large title. As with every `<header>`, it is the banner of the page unless it is in a `<section>`, `<article>` or
 * `<main>`, so with more than one bar on a page put each in the `<section>` of its screen. No events of its own (P6); not form-associated.
 *
 * Reduce Motion: the large title still follows the scroll, because the user moves it (Q12); the titles only fade.
 *
 * @example
 * // <section data-screen="inbox">
 * //   <glass-nav-bar heading="Inbox" large-title>
 * //     <glass-icon-button slot="trailing" label="New message" variant="glass"></glass-icon-button>
 * //   </glass-nav-bar>
 * //   …
 * // </section>
 *
 * @tagname glass-nav-bar
 *
 * @slot - The centre items. They overflow into the menu of the overflow button when they do not fit. On iOS they replace the title in the bar.
 * @slot leading - Items at the inline start, after the back button. They never overflow.
 * @slot trailing - Items at the inline end. They never overflow.
 *
 * @csspart header - The `<header>` around the row and the large title.
 * @csspart base - The row that lays the zones out.
 * @csspart back - The back button.
 * @csspart title - The title in the bar.
 * @csspart large-title - The large title below the row.
 *
 * @cssstate large-title - The large title is in use: `large-title` is set, there is a heading, and the platform is iOS.
 * @cssstate collapsed - The large title has scrolled away and the title shows in the bar.
 * @cssstate overlaid - The bar lies over a scroller that does not hold it.
 *
 * @cssprop {<length>} [--glass-nav-bar-inline-size=100%] - Width of the bar.
 *
 * @attr {string} overflow-label - Accessible name of the overflow button. Default `More`.
 * @attr {string} scroll-target - The id of the scroller behind the bar. Without it: the nearest scroller that holds the bar, else the page.
 * @attr {'auto' | 'ios' | 'macos'} platform - Platform look (setting).
 */
export class GlassNavBar extends GlassToolbarBase {
  static override tagName = 'glass-nav-bar';

  /** @internal The elements the template uses. `define()` registers them first (G26-e). */
  static override dependencies: readonly GlassElementClass[] = [GlassSurface, GlassButton, GlassIconButton, GlassTablerIcon,GlassMenu, GlassMenuItem, GlassMenuSection];

  static override styles = navBarStyles;

  /** `enter` and `exit` fade the title in the bar when the large title collapses and comes back. The rest is the toolbar's. */
  static override motion: MotionMap = {
    ...GlassToolbarBase.motion,
    enter: { token: 'fade' },
    exit: { token: 'fade' },
  };

  readonly #titleMotion = new MotionController(this);

  /** The title of the screen. */
  @property()
  accessor heading = '';

  /** The level of the heading, 1 to 6. */
  @property({ type: Number, attribute: 'heading-level' })
  accessor headingLevel = 1;

  /** Shows the title large below the row until the content scrolls (iOS only). */
  @property({ type: Boolean, reflect: true, attribute: 'large-title' })
  accessor largeTitle = false;

  /** When the back button shows: `auto` (default), `visible` or `hidden`. */
  @property({ reflect: true, attribute: 'back-button' })
  accessor backButton: GlassNavBarBackButton = 'auto';

  /** The accessible name of the back button. English default: the app translates it. */
  @property({ attribute: 'back-label' })
  accessor backLabel = 'Back';

  #stack: StackHost | undefined;
  #leaveStack: (() => void) | undefined;
  /** What the stack last said about this screen. A screen that is popped keeps its button while it leaves. */
  #stackBack = false;
  /** The back button was there at the last update. */
  #backShown = false;
  #stopCollapse: (() => void) | undefined;
  #collapsed = false;
  /** The large title was in use at the last update. */
  #large = false;

  constructor() {
    super();
    new GlassLabelController(this, () => this.renderRoot?.querySelector('.base'), { fallbackName: () => this.heading.trim() || null });
  }

  protected override get shapeOrigin(): HTMLElement {
    return this.renderRoot?.querySelector<HTMLElement>('.row') ?? this;
  }

  protected override get ownLeadingItems(): readonly HTMLElement[] {
    const back = this.renderRoot?.querySelector<HTMLElement>('.back');
    return back ? [back] : [];
  }

  // --- the stack ---

  /** Finds the stack the bar sits in, also through shadow roots. The stack may be defined later than the bar. */
  #joinStack(): void {
    let node = composedParent(this);
    while (node && (node as Element).localName !== 'glass-nav-stack') node = composedParent(node);
    if (!node) return;
    const stack = node as StackHost;
    this.#stack = stack;
    const join = (): void => {
      if (!this.isConnected || this.#stack !== stack || this.#leaveStack) return;
      this.#leaveStack = stack._addBar(this);
      this._stackChanged();
    };
    if (typeof stack._addBar === 'function') join();
    else {
      void customElements.whenDefined('glass-nav-stack').then(async () => {
        join();
        // Only now the screen scrolls by itself (the styles of the stack): before, the bar found the page.
        await (stack as unknown as { updateComplete: Promise<unknown> }).updateComplete;
        if (this.isConnected && this.#stack === stack) this.restartScroll();
      });
    }
  }

  /** @internal The stack moved: whether there is a screen below this one may have changed. */
  _stackChanged(): void {
    const back = this.#stack?._hasBack(this);
    if (back === undefined || back === this.#stackBack) return;
    this.#stackBack = back;
    this.requestUpdate();
  }

  get #showsBack(): boolean {
    if (this.backButton === 'visible') return true;
    return this.backButton !== 'hidden' && this.#stackBack;
  }

  readonly #onBack = (event: Event): void => {
    // After every listener on the way up had its turn to prevent it.
    setTimeout(() => {
      if (event.defaultPrevented) return;
      if (this.#stack && this.#stackBack) this.#stack._back(this);
      else history.back();
    });
  };

  // --- the large title ---

  /** The nearest element above the bar that scrolls. `null`: the page. */
  protected override defaultScroller(): Element | null {
    for (let node = composedParent(this); node; node = composedParent(node)) {
      if (!(node instanceof Element) || node === document.body || node === document.documentElement) continue;
      const overflow = getComputedStyle(node).overflowY;
      if (overflow === 'auto' || overflow === 'scroll') return node;
    }
    return null;
  }

  protected override scrollerChanged(scroller: Element | null): void {
    this.#stopCollapse?.();
    this.setCustomState('overlaid', scroller !== null && !isComposedAncestor(scroller, this));
    const source: EventTarget = scroller ?? document;
    const read = (): void => this.#collapse((scroller ?? document.scrollingElement ?? document.documentElement).scrollTop);
    source.addEventListener('scroll', read, { passive: true });
    this.#stopCollapse = () => source.removeEventListener('scroll', read);
    this.#readCollapse = read;
    read();
  }

  #readCollapse: (() => void) | undefined;

  /** Follows the scroll position: fades the large title and swaps the two titles when it is gone. */
  #collapse(offset: number): void {
    const header = this.renderRoot?.querySelector<HTMLElement>('.header');
    const title = header?.querySelector<HTMLElement>('.title');
    if (!header || !title) return;
    const distance = header.querySelector<HTMLElement>('.large')?.offsetHeight ?? 0;
    const progress = distance > 0 ? Math.min(Math.max(offset / distance, 0), 1) : 0;
    header.style.setProperty('--_glass-nav-bar-collapse', String(progress));
    const large = this.#isLarge;
    const collapsed = large && progress >= COLLAPSED_AT;
    const changed = collapsed !== this.#collapsed;
    if (!changed && large === this.#large) return;
    // The first look, and a bar that gets or loses its large title: no animation.
    const animate = changed && large && this.#large;
    this.#large = large;
    this.#collapsed = collapsed;
    this.setCustomState('collapsed', collapsed);
    const shown = collapsed || !large;
    if (animate) void this.#titleMotion.run(shown ? 'enter' : 'exit', { opacity: shown ? 1 : 0 }, { target: title });
    else this.#titleMotion.track({ opacity: shown ? 1 : 0 }, { target: title });
    // The titles swap which one is the heading.
    if (changed) this.requestUpdate();
  }

  get #isLarge(): boolean {
    return this.largeTitle && this.heading.trim() !== '' && this.resolvedPlatform === 'ios';
  }

  // --- lifecycle ---

  override connectedCallback(): void {
    super.connectedCallback();
    this.#joinStack();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#leaveStack?.();
    this.#leaveStack = undefined;
    this.#stack = undefined;
    this.#stackBack = false;
    this.#stopCollapse?.();
    this.#stopCollapse = undefined;
  }

  protected override setCustomState(name: string, on: boolean): void {
    // On iOS a centre item takes the place of the title in the bar, so the large title stays the heading.
    if (name === 'has-centre' && on !== this.hasCustomState(name)) this.requestUpdate();
    super.setCustomState(name, on);
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    // The row inside the header is the toolbar, so that the header and the large title are not part of it.
    this.internals.role = null;
    this.internals.ariaOrientation = null;
    this.setCustomState('has-title', this.heading.trim() !== '');
    this.setCustomState('large-title', this.#isLarge);
    // A removed attribute sets the property to `null`: that is the default, not a mistake.
    if (changed.has('backButton') && this.backButton != null && !BACK_BUTTONS.includes(this.backButton)) {
      devWarn(`Invalid back-button "${this.backButton}" on <glass-nav-bar>. It works as "auto".`);
    }
  }

  protected override firstUpdated(changed: PropertyValues): void {
    super.firstUpdated(changed);
    const row = this.renderRoot.querySelector('.base');
    row?.setAttribute('role', 'toolbar');
    row?.setAttribute('aria-orientation', 'horizontal');
    // The element that scrolls may have been defined after the bar, and only now says that it scrolls.
    requestAnimationFrame(() => {
      if (this.isConnected) this.restartScroll();
    });
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    this.#readCollapse?.();
    if (this.#showsBack !== this.#backShown) {
      this.#backShown = this.#showsBack;
      this.ownItemsChanged();
    }
  }

  // --- render ---

  protected override renderLeadingItems(): TemplateResult | typeof nothing {
    if (!this.#showsBack) return nothing;
    return html`<glass-icon-button class="back" part="back" type="button" variant="glass" label=${this.backLabel} .icon=${tablerChevronLeft} @click=${this.#onBack}></glass-icon-button>`;
  }

  /** A heading that is hidden from assistive tech while the other title is the one that shows. */
  #heading(className: string, part: string, hidden: boolean): TemplateResult {
    return html`<div class=${className} part=${part} role="heading" aria-level=${this.headingLevel} aria-hidden=${hidden ? 'true' : nothing}>${this.heading}</div>`;
  }

  protected override renderTitle(): TemplateResult {
    return this.#heading('title', 'title', this.#isLarge && !this.#collapsed);
  }

  protected override render(): TemplateResult {
    const titleShown = this.#collapsed && !this.hasCustomState('has-centre');
    return html`<header class="header" part="header">
        <div class="row">${this.renderRow()}</div>
        ${this.#isLarge ? this.#heading('large', 'large-title', titleShown) : nothing}
      </header>
      ${this.renderMenu()}`;
  }
}
