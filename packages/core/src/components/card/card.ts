import { html, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { GlassLabelController } from '../../a11y/label';
import { GlassPreferencesController } from '../../a11y/preferences';
import { GlassElement } from '../../glass-element';
import { FocusRingController } from '../../interaction/focus-ring';
import { HoverController } from '../../interaction/hover';
import { PressController } from '../../interaction/press';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { cardStyles } from './card.styles';

/**
 * A rounded container for content (extra, P18), a plain card. Without `href` it wraps an `<article part="base">`:
 * the grouped secondary background, the content padding and a rounded corner, all tokens. It is not glass and has
 * no event of its own.
 *
 * With `href` (PROVISIONAL, S18-o: a whole-card link is not decided yet, the owner confirms) the base is a real
 * `<a part="base">` that holds the content, so navigation, middle and modifier clicks, the context menu, `target` and
 * `download` are the browser's own and Enter follows the link. `href`, `target`, `rel`, `download`, `hreflang`, `type`,
 * `referrerpolicy` and `ping` are passed to the anchor like `glass-link`. A card link is a link, not an article: its
 * accessible name is its text (or `aria-label` / `aria-labelledby` on the host), so keep the content short, and
 * do not put another link or button inside it. While pressed (pointer or Enter) the card scales
 * with the press animation (`spring.snappy`); it does not dim, so the text keeps its contrast. Under Reduce Motion the
 * scale jumps. On hover the fill gets the tertiary grouped colour.
 *
 * @example
 * // <glass-card><h3>Title</h3><p>Text</p></glass-card>
 * // <glass-card href="/plans/pro">Pro plan</glass-card>
 *
 * @tagname glass-card
 *
 * @slot - The content of the card.
 * @csspart base - The `<article>`, or the `<a>` when `href` is set.
 * @cssstate pressed - A card link is pressed (pointer or Enter).
 * @cssstate hover - A mouse or pen is over a card link (only where hover exists).
 * @cssstate focus-ring-apple - The `focusRing` setting is `apple`: the Apple focus ring replaces the browser's.
 * @cssstate more-contrast - Increase Contrast is on (media query or the `contrast` setting). The card has an outline.
 *
 * @cssprop {<color>} [--glass-card-background=var(--glass-color-background-grouped-secondary)] - Fill of the card.
 * @cssprop {<length>} [--glass-card-radius=var(--glass-radius-card)] - Corner radius.
 * @cssprop {<length>} [--glass-card-padding=var(--glass-space-content)] - Space between the edge and the content.
 *
 * @attr {string} href - Makes the card a link to this address (PROVISIONAL).
 * @attr {string} target - Where to open it (`_blank`, ...). Native.
 * @attr {string} rel - Relationship of the link (`noopener`, ...). Native.
 * @attr {string} download - Downloads the target; the value is the suggested file name. Native.
 * @attr {string} hreflang - Language of the target. Native.
 * @attr {string} type - Media type of the target. Native.
 * @attr {string} referrerpolicy - Referrer policy of the request. Native.
 * @attr {string} ping - Addresses to notify when the link is followed. Native.
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 */
export class GlassCard extends GlassElement {
  static tagName = 'glass-card';

  static override styles = cardStyles;

  /**
   * `press` scales a card link. `enter` and `exit` are declared for the container that adds or removes a card (the
   * registry lists them); the card itself runs none of them.
   */
  static motion: MotionMap = {
    press: { token: 'spring.snappy', interruptible: true },
    enter: { token: 'fade' },
    exit: { token: 'fade' },
  };

  readonly #motion = new MotionController(this);
  readonly #preferences = new GlassPreferencesController(this);

  constructor() {
    super();
    // The controllers add themselves to the host; nothing needs to hold them. Enter presses a link (not Space).
    // `swallowClick: false`: the press only scales and dims, it never cancels a click.
    new PressController(this, {
      onChange: (pressed) => this.setCustomState('pressed', pressed),
      disabled: () => !this.href,
      keys: ['Enter'],
      swallowClick: false,
      motion: this.#motion,
      motionTarget: () => this.renderRoot?.querySelector<HTMLElement>('[part="base"]') ?? null,
    });
    // `aria-label`, `aria-labelledby` and `aria-describedby` of the host name and describe the anchor, or the article.
    new GlassLabelController(this, () => this.renderRoot?.querySelector('[part="base"]'));
    new HoverController(this, {
      onChange: (hovered) => this.setCustomState('hover', hovered),
      disabled: () => !this.href,
    });
    new FocusRingController(this, {
      onChange: (style) => this.setCustomState('focus-ring-apple', style === 'apple'),
    });
  }

  /** The address (PROVISIONAL). With it the whole card is a link. */
  @property()
  accessor href: string | undefined;

  /** Where to open the target (`_blank`, ...). */
  @property()
  accessor target: string | undefined;

  /** Relationship of the link (`noopener`, ...). */
  @property()
  accessor rel: string | undefined;

  /** Downloads the target. An empty value downloads under the name of the target; any other value is the file name. `null` is no download. */
  @property()
  accessor download: string | null = null;

  /** Language of the target. */
  @property()
  accessor hreflang: string | undefined;

  /** Media type of the target. */
  @property()
  accessor type: string | undefined;

  /** Referrer policy of the request. */
  @property()
  accessor referrerpolicy: string | undefined;

  /** Addresses to notify when the link is followed. */
  @property()
  accessor ping: string | undefined;

  override connectedCallback(): void {
    super.connectedCallback();
    // `host.click()` and a click aimed at the host follow the link like a click on the anchor.
    this.addEventListener('click', this.#onHostClick, true);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener('click', this.#onHostClick, true);
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
  }

  protected override render(): TemplateResult {
    if (!this.href) return html`<article part="base"><slot></slot></article>`;
    return html`<a
      part="base"
      href=${this.href}
      target=${ifDefined(this.target ?? undefined)}
      rel=${ifDefined(this.rel ?? undefined)}
      download=${ifDefined(this.download ?? undefined)}
      hreflang=${ifDefined(this.hreflang ?? undefined)}
      type=${ifDefined(this.type ?? undefined)}
      referrerpolicy=${ifDefined(this.referrerpolicy ?? undefined)}
      ping=${ifDefined(this.ping ?? undefined)}
      ><slot></slot
    ></a>`;
  }

  /** A click whose target is the host itself (`el.click()` from code) is passed on to the anchor, once. Nothing is cancelled. */
  readonly #onHostClick = (event: Event): void => {
    if (event.composedPath()[0] !== this) return;
    const anchor = this.renderRoot?.querySelector<HTMLAnchorElement>('a[href]');
    if (!anchor) return;
    event.stopImmediatePropagation();
    anchor.click();
  };
}
