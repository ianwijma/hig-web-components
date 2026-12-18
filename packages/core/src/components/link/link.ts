import { html, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { GlassLabelController } from '../../a11y/label';
import { GlassPreferencesController } from '../../a11y/preferences';
import { devWarn } from '../../config/dev';
import { GlassElement } from '../../glass-element';
import { FocusRingController } from '../../interaction/focus-ring';
import { HoverController } from '../../interaction/hover';
import { PressController } from '../../interaction/press';
import { linkStyles } from './link.styles';

/** How a link is underlined (S06). */
export type GlassLinkUnderline = 'auto' | 'none' | 'hover' | 'always';

const UNDERLINES: readonly GlassLinkUnderline[] = ['auto', 'none', 'hover', 'always'];

interface ParentWatch {
  readonly observer: MutationObserver;
  readonly checks: Set<() => void>;
}

/** One observer per parent for all the links in it (a list of links does not make a list of observers). */
let watches: WeakMap<Node, ParentWatch> | undefined;

/** Created on first use, not at import. */
function parentWatchesMap(): WeakMap<Node, ParentWatch> {
  return (watches ??= new WeakMap());
}

/**
 * Calls `check` when a direct child of `parent` is added or removed, or the text of a direct text child changes.
 * `characterData` needs `subtree` in the platform API, so the records are filtered: a change deeper in a sibling is ignored.
 * Returns the function that stops watching.
 */
function watchParentText(parent: Node, check: () => void): () => void {
  const parentWatches = parentWatchesMap();
  let watch = parentWatches.get(parent);
  if (!watch) {
    const checks = new Set<() => void>();
    const observer = new MutationObserver((records) => {
      if (!records.some((record) => (record.type === 'childList' ? record.target === parent : record.target.parentNode === parent))) return;
      for (const run of [...checks]) run();
    });
    observer.observe(parent, { childList: true, characterData: true, subtree: true });
    watch = { observer, checks };
    parentWatches.set(parent, watch);
  }
  watch.checks.add(check);
  const current = watch;
  return () => {
    current.checks.delete(check);
    if (current.checks.size === 0) {
      current.observer.disconnect();
      if (parentWatches.get(parent) === current) parentWatches.delete(parent);
    }
  };
}

/** True when a sibling text node of the link holds more than white space: the link sits in running text. */
function hasSiblingText(link: Node): boolean {
  for (const node of link.parentNode?.childNodes ?? []) {
    if (node !== link && node.nodeType === Node.TEXT_NODE && (node.nodeValue ?? '').trim() !== '') return true;
  }
  return false;
}

/**
 * A styled text link (extra, P18) in the Apple look of `Link`. It wraps a real `<a part="base">` in its shadow root, so
 * navigation, middle click, modifier clicks, the context menu, `target`, `download` and the keyboard (Enter) are the
 * browser's own. It adds no key handling, no custom event and cancels no click. `href`, `target`, `rel`, `download`,
 * `hreflang`, `type`, `referrerpolicy` and `ping` are passed to the anchor. A link without `href` is like a native `<a>`
 * without `href`: plain text, not focusable, no link role.
 *
 * Running text (S06-i): with `underline="auto"` (the default) the link is underlined when it has a sibling text node
 * with more than white space in its parent (`<p>Read the <glass-link>terms</glass-link>.</p>`), and plain when it stands
 * alone (a lone link, or only other elements around it). Text that is only inside a sibling element does not count.
 * Set `underline="none"` or `"always"` to decide for the link.
 *
 * The text is the accent text colour (`--glass-color-accent-text`, 4.5:1) in the font of the surroundings, with no
 * visited colour and a pointer cursor. While pressed (pointer or Enter) the text dims; under Reduce Motion it dims at
 * once, without a fade. The underline follows `underline` (`auto`, `none`, `hover`, `always`) and is always on under Increase
 * Contrast. Forced colours use `LinkText`. It is an inline element, so it can sit inside a sentence.
 *
 * The accessible name is the text in the default slot, or `aria-label` / `aria-labelledby` on the host (an icon-only link
 * needs one). `aria-describedby` and `aria-current` on the host are passed to the anchor too.
 *
 * @example
 * // <p>Read the <glass-link href="/terms">terms</glass-link> first.</p>
 * // <glass-link href="https://example.com" target="_blank" rel="noopener">Example</glass-link>
 *
 * @tagname glass-link
 *
 * @slot - The link text.
 * @csspart base - The inner `<a>`.
 * @cssstate pressed - The link is pressed (pointer or Enter).
 * @cssstate hover - A mouse or pen is over the link (only where hover exists).
 * @cssstate focus-ring-apple - The `focusRing` setting is `apple`: the Apple focus ring replaces the browser's.
 * @cssstate more-contrast - Increase Contrast is on (media query or the `contrast` setting).
 * @cssstate underline-hover - The underline is `hover`.
 * @cssstate underline-always - The underline is always on: `always`, or `auto` in running text.
 *
 * @attr {string} href - The address. Without it the link is plain text.
 * @attr {string} target - Where to open it (`_blank`, ...). Native.
 * @attr {string} rel - Relationship of the link (`noopener`, ...). Native.
 * @attr {string} download - Downloads the target; the value is the suggested file name. Native.
 * @attr {string} hreflang - Language of the target. Native.
 * @attr {string} type - Media type of the target. Native.
 * @attr {string} referrerpolicy - Referrer policy of the request. Native.
 * @attr {string} ping - Addresses to notify when the link is followed. Native.
 * @attr {string} aria-current - Marks the link as the current item (`page`, `step`, ...). Passed to the inner anchor.
 * @attr {'auto' | 'none' | 'hover' | 'always'} underline - When the text is underlined. Default `auto`: underlined in running text, plain when the link stands alone.
 * @attr {string} accent - Accent colour (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 */
export class GlassLink extends GlassElement {
  static tagName = 'glass-link';

  static override styles: CSSResultGroup = linkStyles;

  readonly #preferences = new GlassPreferencesController(this);

  /** `aria-current` on the host is passed to the anchor, so it is watched too. */
  static override get observedAttributes(): string[] {
    return [...super.observedAttributes, 'aria-current'];
  }

  override attributeChangedCallback(name: string, old: string | null, value: string | null): void {
    super.attributeChangedCallback(name, old, value);
    if (name === 'aria-current') this.requestUpdate();
  }

  constructor() {
    super();
    // The controllers add themselves to the host; nothing needs to hold them. Enter presses a link (not Space).
    // `swallowClick: false`: the press only dims the text, it never cancels a click (a touch that drifts off the line still opens the link).
    new PressController(this, {
      onChange: (pressed) => this.setCustomState('pressed', pressed),
      disabled: () => !this.href,
      keys: ['Enter'],
      swallowClick: false,
    });
    // `aria-label`, `aria-labelledby` and `aria-describedby` of the host name and describe the inner anchor.
    new GlassLabelController(this, () => this.renderRoot?.querySelector('a[part="base"]'));
    new HoverController(this, {
      onChange: (hovered) => this.setCustomState('hover', hovered),
      disabled: () => !this.href,
    });
    new FocusRingController(this, {
      onChange: (style) => this.setCustomState('focus-ring-apple', style === 'apple'),
    });
  }

  /** The address. Without it the link is plain text. */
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

  // S06-i: the default is `auto`. Apple's look (no underline) stands alone; running text needs more than colour (WCAG 1.4.1).
  /**
   * When the text is underlined: `auto` (default: underlined in running text, plain when the link stands alone),
   * `none` (never), `hover` or `always`. Increase Contrast always underlines.
   */
  @property({ reflect: true })
  accessor underline: GlassLinkUnderline = 'auto';

  /** `auto` resolved: running text underlines, a standalone link does not. */
  get #underline(): Exclude<GlassLinkUnderline, 'auto'> {
    const value = UNDERLINES.includes(this.underline) ? this.underline : 'auto';
    if (value === 'auto') return this.#inText ? 'always' : 'none';
    return value;
  }

  #inText = false;
  #stopWatching: (() => void) | undefined;

  /** Re-reads whether the link sits in running text: a text node next to it in its parent that holds more than white space. */
  readonly #checkText = (): void => {
    const next = hasSiblingText(this);
    if (next === this.#inText) return;
    this.#inText = next;
    this.requestUpdate();
  };

  override connectedCallback(): void {
    super.connectedCallback();
    // `host.click()` and a click aimed at the host follow the link like a click on the anchor.
    this.addEventListener('click', this.#onHostClick, true);
    // Only `auto` needs the surroundings; the text next to the link is watched while the link is connected.
    this.#inText = hasSiblingText(this);
    if (this.parentNode && typeof MutationObserver !== 'undefined') {
      this.#stopWatching = watchParentText(this.parentNode, this.#checkText);
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener('click', this.#onHostClick, true);
    this.#stopWatching?.();
    this.#stopWatching = undefined;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (changed.has('underline') && !UNDERLINES.includes(this.underline)) {
      devWarn(`Invalid underline "${this.underline}" on <glass-link>. It is drawn as "auto".`);
    }
    this.setCustomState('underline-hover', this.#underline === 'hover');
    this.setCustomState('underline-always', this.#underline === 'always');
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
  }

  protected override render(): TemplateResult {
    return html`<a
      part="base"
      aria-current=${ifDefined(this.getAttribute('aria-current') ?? undefined)}
      href=${ifDefined(this.href ?? undefined)}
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
