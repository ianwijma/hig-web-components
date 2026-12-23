import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassPreferencesController } from '../../a11y/preferences';
import { devWarn } from '../../config/dev';
import { GlassElement } from '../../glass-element';
import { ScrollController } from '../../gestures/scroll';
import { observeScrollEdges, scrollEdges, type ScrollEdges } from '../../gestures/scroll-hooks';
import { FocusRingController, focusRingStyles } from '../../interaction/focus-ring';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { materialTokenStyles } from '../../tokens/material.generated';
import { scrollViewStyles } from './scroll-view.styles';

/** The look of the edge effect (S04-d). `automatic` is soft on iOS and hard on macOS. */
export type GlassScrollEdgeEffect = 'automatic' | 'soft' | 'hard' | 'none';

/** The scrollbar of the view (S04-g). */
export type GlassScrollbar = 'auto' | 'thin' | 'hidden';

/** An edge a band can sit on. `leading` and `trailing` are the inline start and end. */
type Edge = 'top' | 'bottom' | 'leading' | 'trailing';

const EDGES: readonly Edge[] = ['top', 'bottom', 'leading', 'trailing'];
const DEFAULT_EDGES: readonly Edge[] = ['top', 'bottom'];

/** Pause in ms without a `scroll` event after which a browser without `scrollend` gets one (S04, Q13). */
const SCROLL_END_IDLE_MS = 100;

/** The tab stop is set a frame after the first measure; where no frame runs (a hidden page) it comes after this many ms. */
const TAB_STOP_FALLBACK_MS = 100;

/** The five blur steps of the soft band, each an `<i>` (the radii come from the styles). */
const SOFT_LAYERS = html`<i></i><i></i><i></i><i></i><i></i>`;

/**
 * The component's own tab stop carries this marker. Markup can be copied with the tab stop in it (`cloneNode`, a
 * template, saved `innerHTML`): the copy then knows the `tabindex` is the component's, not the app's.
 */
const OWN_TAB_STOP = 'data-glass-tab-stop';

/**
 * Reads the `edges` value: space-separated tokens. Unknown tokens are ignored; nothing valid means the default. A removed
 * attribute (or a framework binding of `null` or `undefined`) reaches the property as no string at all.
 */
function parseEdges(value: string | null | undefined): ReadonlySet<Edge> {
  const found = new Set<Edge>();
  for (const token of String(value ?? '').toLowerCase().split(/\s+/)) {
    if (token === 'all') for (const edge of EDGES) found.add(edge);
    else if ((EDGES as readonly string[]).includes(token)) found.add(token as Edge);
  }
  return found.size > 0 ? found : new Set(DEFAULT_EDGES);
}

/**
 * A scrolling container with the scroll edge effect (C0-07). The host is the scroller: `scrollTop`, `scrollTo()`,
 * `scrollIntoView()` of a child and the keyboard are the browser's own, and the browser fires `scroll` and `scrollend`
 * on the element itself. Set the height (or `max-height`) in CSS, as for a `<div style="overflow: auto">`.
 *
 * Where content is hidden past an edge, a band appears on that edge: soft (a progressive blur) or hard (a blur, a
 * fill and a line), see `edge-effect`. `edges` picks the edges that may show a band (default top and bottom). The
 * band is drawn in CSS in every renderer, and it sits above glass content in the slot without being a glass surface
 * itself (S04-h: it does not follow the glass level). `scrolling="ios"` adds the rubber band at the edges.
 *
 * A band must not hide what the user focuses or scrolls to, so on every edge that can show a band the view sets
 * `scroll-padding` of one band depth (`--glass-scroll-view-edge-size`, 48px by default). That padding is a normal scroll
 * property: it also moves scroll snap points and where `scrollIntoView()` and focus stop an element. A `scroll-padding`
 * the app sets on the element wins over it.
 *
 * The view is a tab stop only while its content overflows (`tabindex="0"` is added after the first measure and
 * removed when the content fits again), so the keyboard can scroll it in every browser. A `tabindex` set by the app is
 * never changed. The component's own tab stop comes with a `data-glass-tab-stop` attribute, so copied markup (`cloneNode`,
 * saved `innerHTML`) is not taken for a `tabindex` of the app. Name the view with `aria-label` or `aria-labelledby` on the element: with a name it is a `group`, and
 * a development build warns when it becomes focusable without one.
 *
 * `scroll` and `scrollend` do not bubble. A delegated listener on an ancestor needs `{ capture: true }`. Browsers
 * without `scrollend` get one 100 ms after the last `scroll`. Before the element is defined the server markup shows the
 * content unscrolled.
 *
 * @example
 * // <glass-scroll-view aria-label="Messages" style="block-size: 300px">...</glass-scroll-view>
 *
 * @tagname glass-scroll-view
 *
 * @slot - The content that scrolls.
 *
 * @csspart edges - The overlay that holds the bands. It is the size of the scrollport and stays in place while the content scrolls.
 * @csspart edge - One edge band. Each band has `edge` and one of the four parts below.
 * @csspart edge-top - The band on the top edge.
 * @csspart edge-bottom - The band on the bottom edge.
 * @csspart edge-leading - The band on the inline-start edge (the left in left-to-right text).
 * @csspart edge-trailing - The band on the inline-end edge.
 * @csspart content - The wrapper around the slot. It moves during the iOS bounce.
 *
 * @cssstate overflowing - The content is larger than the view on at least one axis.
 * @cssstate overflow-top - Content is hidden above the visible area. Independent of `edges`.
 * @cssstate overflow-bottom - Content is hidden below the visible area.
 * @cssstate overflow-start - Content is hidden past the inline-start edge.
 * @cssstate overflow-end - Content is hidden past the inline-end edge.
 * @cssstate edge-top - A band can show on the top edge (`edges` includes it and `edge-effect` is not `none`). The view keeps one band depth of scroll padding there, unless the app sets its own `scroll-padding`.
 * @cssstate edge-bottom - A band can show on the bottom edge. Same scroll padding rule.
 * @cssstate edge-leading - A band can show on the inline-start edge. Same scroll padding rule.
 * @cssstate edge-trailing - A band can show on the inline-end edge. Same scroll padding rule.
 * @cssstate more-contrast - Increase Contrast is on (media query or the `contrast` setting). The bands get a strong line.
 * @cssstate reduced-transparency - Reduce Transparency is on (media query or the `transparency` setting). The bands are near-solid.
 * @cssstate platform-ios - The resolved platform is iOS.
 * @cssstate platform-macos - The resolved platform is macOS.
 *
 * @fires scroll - The browser's own event, fired on the element itself. It does not bubble: delegate with `{ capture: true }`.
 * @fires scrollend - The browser's own event after scrolling ended, fired on the element itself. It does not bubble.
 *
 * @attr {'browser' | 'ios'} scrolling - `ios` adds the rubber band at the edges, on both axes (setting).
 * @attr {boolean} gestures - `off` turns the touch bounce off (setting). The wheel bounce stays.
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting). `reduced` and `none`: no bounce, the bands change at once.
 *
 * @cssprop {<length>} [--glass-scroll-view-edge-size=var(--glass-size-scroll-edge)] - Depth of each edge band (48 px).
 */
export class GlassScrollView extends GlassElement {
  static tagName = 'glass-scroll-view';

  static override styles = [materialTokenStyles, focusRingStyles, scrollViewStyles];

  /** Nothing in the shadow tree takes focus, so the host must not hand it on (it is the focus target itself). */
  static override shadowRootOptions: ShadowRootInit = { ...GlassElement.shadowRootOptions, delegatesFocus: false };

  /** `drag` is the spring back of the bounce (no overshoot, like UIScrollView). `scroll` is for scroll-linked animation. */
  static motion: MotionMap = { drag: { token: 'spring.smooth' }, scroll: { token: 'spring.smooth' } };

  /** @internal Also observes the attributes the app owns: `tabindex` (it wins over ours) and the name. */
  static override get observedAttributes(): string[] {
    return [...new Set([...super.observedAttributes, 'tabindex', 'aria-label', 'aria-labelledby'])];
  }

  readonly #motion = new MotionController(this);

  /** Private: a public `scroll` would shadow `Element.scroll()`. The host is the scroller. */
  readonly #scroll = new ScrollController(this, {
    content: () => this.renderRoot?.querySelector<HTMLElement>('.content'),
    motion: this.#motion,
    axis: 'both',
  });

  readonly #preferences = new GlassPreferencesController(this);

  readonly #focusRing = new FocusRingController(this, {
    onChange: (style) => this.setCustomState('focus-ring-apple', style === 'apple'),
  });

  /** The look of the bands: `automatic` is soft on iOS and hard on macOS, `none` draws no band. Appearance only (P16). */
  @property({ attribute: 'edge-effect', reflect: true })
  accessor edgeEffect: GlassScrollEdgeEffect = 'automatic';

  /**
   * The edges that may show a band: `top`, `bottom`, `leading`, `trailing` (inline start and end), separated by spaces,
   * or `all`. Unknown tokens are ignored; an empty value or only unknown tokens mean the default. A band shows only
   * where content is hidden as well.
   */
  @property({ reflect: true })
  accessor edges = 'top bottom';

  /** The scrollbar: `thin` (default), `auto` (the browser's) or `hidden` (still scrolls, still a tab stop). */
  @property({ reflect: true })
  accessor scrollbar: GlassScrollbar = 'thin';

  #stopEdges: (() => void) | undefined;
  #resize: ResizeObserver | undefined;
  #resizeBorder: ResizeObserver | undefined;
  /** The content box as the resize observer last reported it: not rounded, and without the scrollbars. */
  #contentBox: DOMRectReadOnly | undefined;
  #pendingTabindex = 0;
  #pendingTabindexTimer: ReturnType<typeof setTimeout> | undefined;
  /** True while the component writes `tabindex`, so the attribute callback does not take that for the app's. */
  #writingTabindex = false;
  /** The app set `tabindex`: from then on the component never touches it. */
  #appTabindex = false;
  /** The component set `tabindex="0"` itself. */
  #ownTabindex = false;
  /** Not overflowing any more while focused: the attribute goes at the next blur. */
  #removeOnBlur = false;
  #warned = false;
  #scrollEndTimer: ReturnType<typeof setTimeout> | undefined;
  #fillScrollEnd = false;

  /** The effect that is drawn: `automatic` resolved by the platform. */
  #effect(): 'soft' | 'hard' | 'none' {
    const effect = this.edgeEffect;
    if (effect === 'none') return 'none';
    if (effect === 'soft' || effect === 'hard') return effect;
    return this.resolvedPlatform === 'ios' ? 'soft' : 'hard';
  }

  override attributeChangedCallback(name: string, old: string | null, value: string | null): void {
    super.attributeChangedCallback(name, old, value);
    if (name === 'tabindex' && !this.#writingTabindex) {
      if (old === null && value === '0' && !this.#ownTabindex && !this.#appTabindex && this.hasAttribute(OWN_TAB_STOP)) {
        // A copy of a view that had the component's tab stop: it is ours here too, and goes when the content fits.
        this.#ownTabindex = true;
        return;
      }
      // Also the same value as ours: an app that sets tabindex="0" while ours is there takes it over.
      this.#appTabindex = true;
      this.#ownTabindex = false;
      this.#removeOnBlur = false;
      this.removeAttribute(OWN_TAB_STOP);
    } else if ((name === 'aria-label' || name === 'aria-labelledby') && old !== value) this.requestUpdate();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // The first render is synchronous, so `scrollTop`, `scrollIntoView()` and `edgeEffect = 'none'` in the task of
    // `append()` work like on a `<div>`: the slot and the bands exist before the caller's next line.
    if (!this.hasUpdated) this.performUpdate();
    if (this.hasAttribute('tabindex') && !this.#ownTabindex) this.#appTabindex = true;
    this.addEventListener('blur', this.#onBlur);
    this.#observe();
  }

  override disconnectedCallback(): void {
    this.removeEventListener('blur', this.#onBlur);
    this.#stopObserving();
    super.disconnectedCallback();
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    const { moreContrast, reducedTransparency } = this.#preferences.value;
    this.setCustomState('more-contrast', moreContrast);
    this.setCustomState('reduced-transparency', reducedTransparency);
    // The edges that can show a band: the styles keep that much scroll padding there.
    const shown = this.#effect() === 'none' ? new Set<Edge>() : parseEdges(this.edges);
    for (const edge of EDGES) this.setCustomState(`edge-${edge}`, shown.has(edge));
    // A group once it has a name. The app's own `role` attribute wins over this.
    this.internals.role = this.hasAttribute('aria-label') || this.hasAttribute('aria-labelledby') ? 'group' : null;
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    this.#measure();
  }

  protected override render(): TemplateResult {
    const effect = this.#effect();
    const edges = parseEdges(this.edges);
    // No white space between the tags: with `white-space: pre-line` on the host (it is inherited), a text node between
    // two blocks would become a line of its own and make the view scroll.
    const bands =
      effect === 'none'
        ? nothing
        : EDGES.filter((edge) => edges.has(edge)).map(
            (edge) =>
              html`<div class="edge ${edge}" part="edge edge-${edge}">${effect === 'soft' ? SOFT_LAYERS : nothing}</div>`,
          );
    return html`<div class="stage"><div class="edges" part="edges" aria-hidden="true" data-style=${effect === 'none' ? nothing : effect}>${bands}</div><div class="content" part="content"><slot></slot></div></div>`;
  }

  /** The overlay that holds the bands. Only there after the first render. */
  get #overlay(): HTMLElement | null {
    return this.hasUpdated ? this.renderRoot.querySelector<HTMLElement>('.edges') : null;
  }

  /**
   * Starts watching the scroll position (the edge states, the tab stop) and the size of the scrollport.
   * The overlay must match the scrollport, so its size is the one measurement the component takes (`clientWidth` and
   * `clientHeight`): a sticky box cannot take "the size of the scroller" from CSS.
   */
  #observe(): void {
    if (this.#stopEdges) return;
    let first = true;
    // The content wrapper of the shadow tree is watched as well: text that grows in place, or a child with
    // `display: contents`, has no box of its own that changes size.
    const content = this.renderRoot.querySelector('.content');
    this.#stopEdges = observeScrollEdges(this, (edges) => {
      this.#applyEdges(edges);
      // The first report comes in the task of the first render. The tab stop waits for the next frame, so a server-rendered
      // page that is hydrated sees no extra attribute.
      if (first) {
        first = false;
        // A page that is not visible or focused (WebKit with several windows) runs no frame, so a timer is the backup:
        // the tab stop must not wait for a frame that may never come.
        const run = (): void => {
          cancelAnimationFrame(this.#pendingTabindex);
          clearTimeout(this.#pendingTabindexTimer);
          this.#syncTabindex();
        };
        this.#pendingTabindex = requestAnimationFrame(run);
        this.#pendingTabindexTimer = setTimeout(run, TAB_STOP_FALLBACK_MS);
      } else {
        this.#syncTabindex();
      }
    }, content ? [content] : []);
    if (typeof ResizeObserver === 'function') {
      this.#resize = new ResizeObserver((entries) => {
        this.#contentBox = entries[entries.length - 1]?.contentRect;
        this.#measure();
      });
      this.#resize.observe(this);
      // The border box as well as the content box (a second observer: one observer keeps one box per element). A padding
      // change that leaves the content box alone (a height that comes from the content) moves the scrollport and the
      // padding the overlay covers.
      this.#resizeBorder = new ResizeObserver(() => this.#measure());
      this.#resizeBorder.observe(this, { box: 'border-box' });
    }
    this.#measure();
    // A browser without `scrollend` gets one after the scrolling went quiet.
    this.#fillScrollEnd = !('onscrollend' in window);
    if (this.#fillScrollEnd) this.addEventListener('scroll', this.#onScrollForEnd, { passive: true });
  }

  #stopObserving(): void {
    this.#stopEdges?.();
    this.#stopEdges = undefined;
    this.#resize?.disconnect();
    this.#resize = undefined;
    this.#contentBox = undefined;
    this.#resizeBorder?.disconnect();
    this.#resizeBorder = undefined;
    cancelAnimationFrame(this.#pendingTabindex);
    clearTimeout(this.#pendingTabindexTimer);
    clearTimeout(this.#scrollEndTimer);
    this.#scrollEndTimer = undefined;
    this.removeEventListener('scroll', this.#onScrollForEnd);
  }

  /**
   * Writes the size of the scrollport on the overlay, and the padding of the host (the overlay covers the padding, the
   * content does not: see the styles). `clientWidth` and `clientHeight` include the padding.
   */
  #measure(): void {
    const overlay = this.#overlay;
    if (!overlay) return;
    const style = getComputedStyle(this);
    // `clientWidth` and `clientHeight` are whole pixels. A size like 200.6px (browser zoom) is rounded up, and an overlay
    // 0.4px larger than the scrollport gives a scroll range of its own (Firefox). The observed content box plus the
    // padding is the exact size. It only takes the rounding away (less than a pixel): where the two differ by more (WebKit
    // with `scrollbar-gutter: stable both-edges` leaves both gutters out of the content box), the client size stands.
    let width = this.clientWidth;
    let height = this.clientHeight;
    const box = this.#contentBox;
    if (box) {
      const exactWidth = box.width + (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
      const exactHeight = box.height + (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
      if (exactWidth < width && width - exactWidth < 1) width = exactWidth;
      if (exactHeight < height && height - exactHeight < 1) height = exactHeight;
    }
    // glass-allow-value: the overlay is as big as the scrollport, a measured size in px that no token can hold
    overlay.style.setProperty('--_vw', `${width}px`);
    // glass-allow-value: same measured size, the other axis
    overlay.style.setProperty('--_vh', `${height}px`);
    // glass-allow-value: the padding of the host, measured in px
    overlay.style.setProperty('--_pt', style.paddingBlockStart);
    // glass-allow-value: same, the inline start side (the right in right-to-left text)
    overlay.style.setProperty('--_ps', style.paddingInlineStart);
    // glass-allow-value: same, the inline end side
    overlay.style.setProperty('--_pe', style.paddingInlineEnd);
  }

  #applyEdges(edges: ScrollEdges): void {
    this.setCustomState('overflow-top', edges.top);
    this.setCustomState('overflow-bottom', edges.bottom);
    this.setCustomState('overflow-start', edges.start);
    this.setCustomState('overflow-end', edges.end);
    this.setCustomState('overflowing', edges.top || edges.bottom || edges.start || edges.end);
  }

  /** `scrollend` for a browser that has none: one event, 100 ms after the last `scroll`. */
  readonly #onScrollForEnd = (): void => {
    clearTimeout(this.#scrollEndTimer);
    this.#scrollEndTimer = setTimeout(() => {
      this.#scrollEndTimer = undefined;
      this.dispatchEvent(new Event('scrollend'));
    }, SCROLL_END_IDLE_MS);
  };

  /** The tab stop: while the content overflows, unless the app owns `tabindex`. */
  #syncTabindex(): void {
    if (this.#appTabindex || !this.isConnected) return;
    // Read the edges again: the observers report on a frame, and a frame can come late (WebKit while it lays out a long table), so the
    // state may still be the one from before the content rendered. The timer fallback must not act on that old state.
    this.#applyEdges(scrollEdges(this));
    if (this.hasCustomState('overflowing')) {
      this.#removeOnBlur = false;
      if (this.hasAttribute('tabindex')) return;
      this.#writeTabindex('0');
      this.#ownTabindex = true;
      if (!this.#warned && !this.hasAttribute('aria-label') && !this.hasAttribute('aria-labelledby')) {
        this.#warned = true;
        devWarn(
          '<glass-scroll-view> is a tab stop while it overflows, but it has no name. Set aria-label="..." or aria-labelledby="..." on it.',
        );
      }
    } else if (this.#ownTabindex) {
      // Focus stays where it is until the user leaves.
      if (this.matches(':focus')) this.#removeOnBlur = true;
      else this.#dropTabindex();
    }
  }

  #dropTabindex(): void {
    this.#removeOnBlur = false;
    this.#ownTabindex = false;
    this.#writeTabindex(null);
  }

  #writeTabindex(value: string | null): void {
    this.#writingTabindex = true;
    try {
      if (value === null) {
        this.removeAttribute('tabindex');
        this.removeAttribute(OWN_TAB_STOP);
      } else {
        this.setAttribute(OWN_TAB_STOP, '');
        this.setAttribute('tabindex', value);
      }
    } finally {
      this.#writingTabindex = false;
    }
  }

  readonly #onBlur = (): void => {
    if (this.#removeOnBlur && !this.hasCustomState('overflowing') && !this.#appTabindex) this.#dropTabindex();
  };
}
