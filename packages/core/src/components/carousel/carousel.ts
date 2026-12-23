import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { keyed } from 'lit/directives/keyed.js';
import { GlassPreferencesController } from '../../a11y/preferences';
import { devWarn } from '../../config/dev';
import { GlassElement } from '../../glass-element';
import { tablerChevronLeft, tablerChevronRight } from '../../icons/tabler.generated';
import { FocusRingController, focusRingStyles } from '../../interaction/focus-ring';
import { HoverController } from '../../interaction/hover';
import { DEFAULT_NEXT_LABEL, DEFAULT_PREVIOUS_LABEL, DEFAULT_SLIDE_LABEL } from '../../locale/strings';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { GlassScrollView } from '../scroll-view/scroll-view';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { carouselStyles } from './carousel.styles';

/** Where a slide stops after a scroll: its start edge (App Store shelf), its centre, or nowhere (no snapping). */
export type GlassCarouselSnap = 'start' | 'center' | 'none';

/** Which previous and next buttons are shown (OC-7). */
export type GlassCarouselControls = 'automatic' | 'always' | 'none';

/** Slack in px for fractional scroll positions and sub-pixel layout. */
const TOLERANCE = 1;

/** The elements a keyboard user can Tab to, in the light DOM of a slide. */
const FOCUSABLE =
  'a[href], area[href], button, input:not([type="hidden"]), select, textarea, summary, iframe, [contenteditable]:not([contenteditable="false"]), audio[controls], video[controls], [tabindex]';

/** True when the element is a tab stop of its own: focusable by selector (and not taken out with `tabindex="-1"` or `disabled`) or a host that delegates focus. */
function isTabStop(element: Element): boolean {
  if (element.shadowRoot?.delegatesFocus && !element.hasAttribute('disabled') && element.getAttribute('tabindex') !== '-1') return true;
  if (!element.matches(FOCUSABLE)) return false;
  if (element.hasAttribute('disabled') || element.closest('[inert]')) return false;
  const tabindex = element.getAttribute('tabindex');
  return tabindex === null || Number(tabindex) >= 0;
}

/** Reads the attribute value of `controls` (a removed attribute, or a framework binding of `null` or `undefined`, is no string at all). */
function parseControls(value: string | null | undefined): GlassCarouselControls {
  return value === 'always' || value === 'none' ? value : 'automatic';
}

/** Reads the attribute value of `snap`. Anything unknown is `start`. */
function parseSnap(value: string | null | undefined): GlassCarouselSnap {
  return value === 'center' || value === 'none' ? value : 'start';
}

/**
 * A horizontal shelf of any elements with scroll snap (C3-15, an extra), like the card shelves of the App Store. Every child
 * element is one slide. The shelf is a scroll view: swipe, wheel, trackpad and keyboard scrolling are the browser's own,
 * and each slide snaps into place when the scrolling ends. There is no automatic rotation, so no live region and no
 * pause control are needed (WCAG 2.2.2).
 *
 * Without a native element for it (D: Q18), the carousel is custom: a scroll-snap container in a `glass-scroll-view`. The
 * host is a `region` with the role description "carousel", named by `label`, `aria-label` or `aria-labelledby` (a
 * development build warns when it has no name). Every child is wrapped in a `group` with the role description "slide",
 * named "1 of 5" by the `slide-label` template. The slides' own content stays in the light DOM.
 *
 * Without a pointer: Tab moves through the focusable content of the slides, and the browser scrolls the focused element
 * into view where the snap and the inset keep it clear of the edge. When no slide has focusable content, the scroller
 * itself is a tab stop (while it overflows) and the arrow keys scroll it. The previous and next buttons are native
 * `<button>` elements, `aria-disabled` at the ends (they stay Tab stops, so Shift+Tab walks the same stops as Tab). They page by the number of fully visible slides.
 *
 * `controls` picks the buttons: `automatic` (default) shows round chevron buttons at both ends on macOS while the pointer
 * is over the carousel or the focus is inside it, and none on iOS; `always` shows them on both platforms; `none` shows
 * none. The look of the buttons is one clearly marked block in the styles.
 *
 * Paging scrolls with `behavior: 'smooth'`, and with `auto` (a jump) under Reduce Motion and `motion="none"`.
 * In right-to-left text the shelf starts at the right, the buttons and chevrons are mirrored, and `next()` goes towards the inline end.
 *
 * `scroll` and `scrollend` are the browser's own events of the inner scroller, fired again on the host. They do not bubble: a
 * delegated listener on an ancestor needs `{ capture: true }`.
 *
 * @example
 * // <glass-carousel label="Featured apps" style="--glass-carousel-item-size: 20rem">
 * //   <glass-card>...</glass-card>
 * //   <glass-card>...</glass-card>
 * // </glass-carousel>
 *
 * @tagname glass-carousel
 *
 * @slot - The slides: any elements, one slide each.
 *
 * @csspart scroller - The scroll view that holds the slides.
 * @csspart slide - The group around one slide. Each has `role="group"` and `aria-roledescription="slide"`.
 * @csspart previous - The previous button (macOS, or with `controls="always"`).
 * @csspart next - The next button.
 *
 * @cssprop {<length>} [--glass-carousel-item-size=var(--glass-size-carousel-item-size)] - Inline size of one slide (280 px on iOS, 320 px on macOS).
 * @cssprop {<length>} [--glass-carousel-gap=var(--glass-space-carousel-gap)] - Space between slides.
 * @cssprop {<length>} [--glass-carousel-inset=var(--glass-space-carousel-inset)] - Space before the first and after the last slide. It is also the scroll padding, so a snapped slide keeps this distance from the edge. Set it to the margin of the page content next to it.
 *
 * @cssstate controls-visible - The previous and next buttons are shown: `controls="always"`, or the pointer is over the carousel, or the focus is inside it.
 * @cssstate more-contrast - Increase Contrast is on (media query or the `contrast` setting). The buttons get a strong border.
 * @cssstate platform-ios - The resolved platform is iOS.
 * @cssstate platform-macos - The resolved platform is macOS.
 *
 * @fires scroll - The browser's own event of the scroller, fired on the host. It does not bubble: delegate with `{ capture: true }`.
 * @fires scrollend - The browser's own event after scrolling ended, fired on the host. It does not bubble.
 *
 * @attr {'browser' | 'ios'} scrolling - `ios` adds the rubber band at the ends of the shelf (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting). `reduced` and `none`: paging jumps, the buttons change at once.
 */
export class GlassCarousel extends GlassElement {
  static tagName = 'glass-carousel';

  /** @internal The elements the template uses. `define(GlassCarousel)` registers them first (G26-e). */
  static dependencies = [GlassScrollView, GlassTablerIcon];

  static override styles = [focusRingStyles, carouselStyles];

  /**
   * Slides are assigned by hand, one per wrapper group. The shadow root does not delegate focus: the host is not a tab
   * stop and the scroller (or the content of a slide) is.
   */
  static override shadowRootOptions: ShadowRootInit = {
    ...GlassElement.shadowRootOptions,
    delegatesFocus: false,
    slotAssignment: 'manual',
  };

  /** `scroll` is the paging scroll (smooth, a jump under Reduce Motion), `enter` and `exit` fade the buttons in and out. */
  static motion: MotionMap = {
    scroll: { token: 'spring.smooth' },
    enter: { token: 'fade' },
    exit: { token: 'fade' },
  };

  readonly #motion = new MotionController(this);

  readonly #preferences = new GlassPreferencesController(this);

  readonly #focusRing = new FocusRingController(this, {
    onChange: (style) => this.setCustomState('focus-ring-apple', style === 'apple'),
  });

  readonly #hover = new HoverController(this, { onChange: () => this.#syncControls() });

  /** The accessible name of the carousel, for a region that is a landmark. `aria-label` and `aria-labelledby` on the host win over it. */
  @property()
  accessor label = '';

  /** The accessible name of the previous button. Default: "Previous" (English). Replace it for other languages. */
  @property({ attribute: 'previous-label' })
  accessor previousLabel = '';

  /** The accessible name of the next button. Default: "Next" (English). */
  @property({ attribute: 'next-label' })
  accessor nextLabel = '';

  /**
   * The name of a slide, a template: `{index}` is its 1-based number and `{count}` the number of slides. Default:
   * "{index} of {count}" (English).
   */
  @property({ attribute: 'slide-label' })
  accessor slideLabel = '';

  /** The previous and next buttons: `automatic` (default), `always` or `none`. */
  @property({ reflect: true })
  accessor controls: GlassCarouselControls = 'automatic';

  /** Where a slide stops after a scroll: `start` (default), `center` or `none` (no snapping). */
  @property({ reflect: true })
  accessor snap: GlassCarouselSnap = 'start';

  /** The slides of the last update: the element children of the host. */
  #slides: HTMLElement[] = [];
  /** True while a slide holds something the keyboard can Tab to. */
  #focusable = false;
  /** True while the slides are wider than the scroller. */
  #overflowing = false;
  #atStart = true;
  #atEnd = false;
  #focusWithin = false;
  #warned = false;
  /** False until the first render is done: it sets `tabindex="-1"` on the scroller so the scroll view leaves the attribute to us. */
  #bootstrapped = false;
  /** What the buttons were last faded to, and for which controls mode (a new mode makes new buttons). */
  #shown = false;
  #shownMode: GlassCarouselControls | undefined;

  #attached = false;
  #scroller: HTMLElement | null = null;
  #resize: ResizeObserver | undefined;
  #mutations: MutationObserver | undefined;

  override connectedCallback(): void {
    super.connectedCallback();
    // A moved element renders no new template: the listeners come back here. The first connect attaches after the first render.
    if (this.hasUpdated) this.#attach();
  }

  override disconnectedCallback(): void {
    this.#detach();
    super.disconnectedCallback();
  }

  /** Scrolls one page towards the inline end: as many slides as were fully visible. At the end it does nothing. */
  next(): void {
    this.#page(1);
  }

  /** Scrolls one page towards the inline start: as many slides as were fully visible. At the start it does nothing. */
  previous(): void {
    this.#page(-1);
  }

  /** Scrolls slide `index` (0-based) to its snap position. An index out of range goes to the nearest slide; no slides or a value that is not a number do nothing. */
  scrollToItem(index: number): void {
    const count = this.#slideElements().length;
    const number = Math.trunc(Number(index));
    if (count === 0 || !Number.isFinite(number)) return;
    this.#scrollToSlide(Math.min(Math.max(number, 0), count - 1));
  }

  // --- the template ---

  /** `automatic` is the buttons on macOS only: iOS has none. */
  #controlsMode(): GlassCarouselControls {
    const controls = parseControls(this.controls);
    if (controls === 'automatic' && this.resolvedPlatform === 'ios') return 'none';
    return controls;
  }

  #name(): string | undefined {
    return this.getAttribute('aria-label')?.trim() || (this.label ?? '').trim() || undefined;
  }

  #slideName(index: number, count: number): string {
    const template = (this.slideLabel ?? '').trim() || DEFAULT_SLIDE_LABEL;
    return template.replaceAll('{index}', String(index + 1)).replaceAll('{count}', String(count));
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.internals.role = 'region';
    this.internals.ariaRoleDescription = 'carousel';
    this.#slides = [...this.children] as HTMLElement[];
    this.#focusable = this.#hasFocusableContent();
    const controls = this.#controlsMode();
    const snap = parseSnap(this.snap);
    this.setCustomState('snap-center', snap === 'center');
    this.setCustomState('snap-none', snap === 'none');
    this.setCustomState('controls-automatic', controls === 'automatic');
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
    // The name of the region: the app's `aria-label` and `aria-labelledby` on the host win over this default.
    this.internals.ariaLabel = (this.label ?? '').trim() || null;
    // A new mode makes new buttons (see render), which start hidden.
    if (this.#shownMode !== controls) {
      this.#shownMode = controls;
      this.#shown = false;
    }
  }

  protected override render(): TemplateResult {
    const slides = this.#slides;
    const mode = this.#controlsMode();
    // A scroller that has nothing focusable inside is the tab stop (while it overflows), so the keyboard can scroll it. With
    // focusable content, Tab goes to that content and the browser scrolls it into view. A `tabindex="-1"` would do the
    // opposite of what is wanted: a shadow host with a negative tabindex takes its whole tree, the slotted slides too, out of
    // the tab order. So the attribute is either "0" or absent. The scroll view keeps its own tab stop (`tabindex` "0" while it
    // overflows) until the app sets the attribute once; the first render does that with "-1", and the next one removes it.
    // From then on the scroll view leaves the attribute alone.
    const tabbable = !this.#focusable && this.#overflowing;
    const tabindex = !this.#bootstrapped ? '-1' : tabbable ? '0' : undefined;
    return html`${keyed(mode, mode === 'none' ? nothing : this.#renderButton(-1))}<glass-scroll-view
        id="scroller"
        class="scroller"
        part="scroller"
        edge-effect="none"
        tabindex=${ifDefined(tabindex)}
        aria-label=${ifDefined(tabbable ? this.#name() : undefined)}
        ><div class="track">${slides.map(
          (_, index) =>
            html`<div class="slide" part="slide" role="group" aria-roledescription="slide" aria-label=${this.#slideName(index, slides.length)}><slot></slot></div>`,
        )}</div></glass-scroll-view
      >${keyed(mode, mode === 'none' ? nothing : this.#renderButton(1))}`;
  }

  /** One of the two buttons. `direction` is -1 (previous, towards the inline start) or 1 (next). The left chevron mirrors itself in right-to-left text. */
  #renderButton(direction: -1 | 1): TemplateResult {
    const next = direction > 0;
    const label = next ? this.nextLabel || DEFAULT_NEXT_LABEL : this.previousLabel || DEFAULT_PREVIOUS_LABEL;
    return html`<button
      class=${next ? 'button next' : 'button previous'}
      part=${next ? 'next' : 'previous'}
      type="button"
      data-direction=${direction}
      aria-label=${label}
      aria-controls="scroller"
      aria-disabled=${(next ? this.#atEnd : this.#atStart) ? 'true' : 'false'}
    >
      <glass-tabler-icon .icon=${next ? tablerChevronRight : tablerChevronLeft} aria-hidden="true"></glass-tabler-icon>
    </button>`;
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (!this.#bootstrapped) {
      this.#bootstrapped = true;
      this.requestUpdate();
    }
    this.#assignSlides();
    if (this.isConnected && !this.#attached) this.#attach();
    this.#measure();
    this.#syncControls();
    if (!this.#warned) queueMicrotask(() => this.#warnWithoutName());
  }

  /** Puts child `i` into the slot of slide `i`. Manual assignment: a child that was moved or removed leaves its slot empty until the next pass. */
  #assignSlides(): void {
    const slots = this.renderRoot.querySelectorAll<HTMLSlotElement>('.slide > slot');
    slots.forEach((slot, index) => {
      const slide = this.#slides[index];
      if (slide && slot.assignedNodes()[0] !== slide) slot.assign(slide);
    });
  }

  #warnWithoutName(): void {
    if (this.#warned || !this.isConnected) return;
    if (this.#name() || this.hasAttribute('aria-labelledby')) return;
    this.#warned = true;
    devWarn('<glass-carousel> has no accessible name. Set the "label" attribute, or aria-label or aria-labelledby on the host.');
  }

  /** True when a slide has content the keyboard can Tab to: a link, a button, a field, a tab stop of its own, or a component that delegates focus. */
  #hasFocusableContent(slides: readonly Element[] = this.#slides): boolean {
    for (const slide of slides) {
      if (isTabStop(slide)) return true;
      for (const descendant of slide.querySelectorAll('*')) if (isTabStop(descendant)) return true;
    }
    return false;
  }

  // --- listeners that live while connected ---

  #attach(): void {
    if (this.#attached) return;
    const scroller = this.renderRoot.querySelector<HTMLElement>('.scroller');
    if (!scroller) return;
    this.#attached = true;
    this.#scroller = scroller;
    scroller.addEventListener('scroll', this.#onScroll, { passive: true });
    scroller.addEventListener('scrollend', this.#onScrollEnd);
    this.renderRoot.addEventListener('click', this.#onClick);
    this.addEventListener('focusin', this.#onFocusIn);
    this.addEventListener('focusout', this.#onFocusOut);
    if (typeof ResizeObserver === 'function') {
      this.#resize = new ResizeObserver(() => this.#measure());
      this.#resize.observe(scroller);
      const track = scroller.querySelector('.track');
      if (track) this.#resize.observe(track);
    }
    if (typeof MutationObserver === 'function') {
      // The slides are the children: added, removed or reordered children, and a change inside a slide that changes whether it has
      // something to Tab to, render again.
      this.#mutations = new MutationObserver(() => this.#onMutation());
      this.#mutations.observe(this, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['tabindex', 'disabled', 'href', 'contenteditable', 'inert'],
      });
    }
  }

  #detach(): void {
    if (!this.#attached) return;
    this.#attached = false;
    this.#scroller?.removeEventListener('scroll', this.#onScroll);
    this.#scroller?.removeEventListener('scrollend', this.#onScrollEnd);
    this.#scroller = null;
    this.renderRoot.removeEventListener('click', this.#onClick);
    this.removeEventListener('focusin', this.#onFocusIn);
    this.removeEventListener('focusout', this.#onFocusOut);
    this.#resize?.disconnect();
    this.#resize = undefined;
    this.#mutations?.disconnect();
    this.#mutations = undefined;
    this.#focusWithin = false;
  }

  /** The browser's own `scroll` of the scroller, again on the host: a new event that does not bubble. */
  readonly #onScroll = (): void => {
    this.dispatchEvent(new Event('scroll'));
    this.#measure();
  };

  readonly #onScrollEnd = (): void => {
    this.dispatchEvent(new Event('scrollend'));
    this.#measure();
  };

  readonly #onClick = (event: Event): void => {
    const target = event.target;
    const button = target instanceof Element ? target.closest<HTMLButtonElement>('button[data-direction]') : null;
    // An end button is `aria-disabled`, not `disabled`: it stays a Tab stop, so Tab and Shift+Tab walk the same stops (a button
    // that goes disabled while the focus scrolls the shelf would be skipped in one direction only).
    if (!button || button.getAttribute('aria-disabled') === 'true') return;
    this.#page(button.dataset.direction === '1' ? 1 : -1);
  };

  readonly #onFocusIn = (): void => {
    this.#focusWithin = true;
    this.#syncControls();
  };

  readonly #onFocusOut = (event: FocusEvent): void => {
    const to = event.relatedTarget;
    this.#focusWithin = to instanceof Node && (to === this || this.contains(to));
    this.#syncControls();
  };

  #onMutation(): void {
    const slides = [...this.children];
    const same = slides.length === this.#slides.length && slides.every((slide, index) => slide === this.#slides[index]);
    if (!same || this.#hasFocusableContent(slides) !== this.#focusable) this.requestUpdate();
  }

  // --- measuring ---

  /** Reads where the scroller is: at an end, and whether it overflows. Renders again only when one of them changed. */
  #measure(): void {
    const scroller = this.#scroller;
    if (!scroller) return;
    const max = scroller.scrollWidth - scroller.clientWidth;
    // Right-to-left scrollers have negative scroll positions in current browsers, positive in old ones: the size is what matters.
    const position = Math.abs(scroller.scrollLeft);
    const overflowing = max > TOLERANCE;
    const atStart = position <= TOLERANCE;
    const atEnd = !overflowing || position >= max - TOLERANCE;
    if (overflowing === this.#overflowing && atStart === this.#atStart && atEnd === this.#atEnd) return;
    this.#overflowing = overflowing;
    this.#atStart = atStart;
    this.#atEnd = atEnd;
    this.requestUpdate();
  }

  /** Shows the buttons while the pointer is over the carousel or the focus is inside it (`controls="automatic"`): a fade. */
  #syncControls(): void {
    const mode = this.#controlsMode();
    const shown = mode === 'always' || this.#hover.hovered || this.#focusWithin;
    this.setCustomState('controls-visible', shown && mode !== 'none');
    if (mode !== 'automatic' || shown === this.#shown) return;
    this.#shown = shown;
    for (const button of this.renderRoot.querySelectorAll<HTMLElement>('.button')) {
      void this.#motion.run(shown ? 'enter' : 'exit', { opacity: shown ? 1 : 0 }, { target: button });
    }
  }

  // --- paging ---

  #slideElements(): HTMLElement[] {
    return [...this.renderRoot.querySelectorAll<HTMLElement>('.slide')];
  }

  /** `smooth`, and a jump under Reduce Motion, `motion="reduced"` and `motion="none"` (the `scroll` key of the motion map). */
  #behavior(): ScrollBehavior {
    return this.#motion.modeFor('scroll') === 'full' ? 'smooth' : 'auto';
  }

  /**
   * Where every slide is, measured along the inline axis from the inline-start edge of the scroller (so right-to-left needs
   * no special case), with the scroll padding at both ends and the width of the scroller.
   */
  #layout(scroller: HTMLElement): { offsets: { start: number; end: number }[]; paddingStart: number; paddingEnd: number; width: number; rtl: boolean } {
    const box = scroller.getBoundingClientRect();
    const style = getComputedStyle(scroller);
    const rtl = style.direction === 'rtl';
    const offsets = this.#slideElements().map((slide) => {
      const rect = slide.getBoundingClientRect();
      return rtl ? { start: box.right - rect.right, end: box.right - rect.left } : { start: rect.left - box.left, end: rect.right - box.left };
    });
    return {
      offsets,
      paddingStart: parseFloat(style.scrollPaddingInlineStart) || 0,
      paddingEnd: parseFloat(style.scrollPaddingInlineEnd) || 0,
      width: box.width,
      rtl,
    };
  }

  /** Scrolls one page: the number of fully visible slides (at least one), from the first fully visible slide. */
  #page(direction: -1 | 1): void {
    const scroller = this.#scroller ?? this.renderRoot?.querySelector<HTMLElement>('.scroller') ?? null;
    if (!scroller) return;
    const { offsets, paddingStart, paddingEnd, width } = this.#layout(scroller);
    if (offsets.length === 0) return;
    const visible = (offset: { start: number; end: number }): boolean =>
      offset.start >= paddingStart - TOLERANCE && offset.end <= width - paddingEnd + TOLERANCE;
    const pageSize = Math.max(1, offsets.filter(visible).length);
    let first = offsets.findIndex(visible);
    if (first < 0) first = offsets.findIndex((offset) => offset.end > paddingStart + TOLERANCE);
    if (first < 0) first = 0;
    const target = direction > 0 ? Math.min(first + pageSize, offsets.length - 1) : Math.max(first - pageSize, 0);
    this.#scrollToSlide(target);
  }

  /** Scrolls the scroller (only that: `scrollIntoView` would scroll the page as well) so slide `index` is at its snap position. */
  #scrollToSlide(index: number): void {
    const scroller = this.#scroller ?? this.renderRoot?.querySelector<HTMLElement>('.scroller') ?? null;
    if (!scroller) return;
    const { offsets, paddingStart, width, rtl } = this.#layout(scroller);
    const slide = offsets[index];
    if (!slide) return;
    const distance = parseSnap(this.snap) === 'center' ? (slide.start + slide.end) / 2 - width / 2 : slide.start - paddingStart;
    if (Math.abs(distance) < TOLERANCE) return;
    scroller.scrollBy({ left: rtl ? -distance : distance, behavior: this.#behavior() });
  }
}
