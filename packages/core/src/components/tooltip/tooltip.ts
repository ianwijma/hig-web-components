import { html, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassPreferencesController } from '../../a11y/preferences';
import { GlassPopoverBase } from '../../bases/popover-base';
import { devWarn } from '../../config/dev';
import { HoverIntentController } from '../../interaction/hover-intent';
import { upgradeProperties } from '../../mixins/upgrade-properties';
import { popoverStyles } from '../../overlay/popover';
import { tooltipStyles } from './tooltip.styles';

/** Counter of generated ids (`glass-tooltip-<n>`). Starts at the first tooltip that needs one (Q24). */
let idCount = 0;

/**
 * A small help bubble for a control: a text that appears after the pointer rests on the anchor, or at once when the
 * anchor gets keyboard focus (C4-09). Point it at its anchor with `for`, the id of an element in the same tree scope
 * (the same rule as `<label for>`).
 *
 * ```html
 * <glass-button id="save" type="button">Save</glass-button>
 * <glass-tooltip for="save">Save the document</glass-tooltip>
 * ```
 *
 * - **When it shows.** A mouse or pen shows it after 1 second (S09-e), or at once when another tooltip is open or one
 *   closed less than 300 ms ago. Keyboard focus shows it at once. A touch never shows it (S09-d): a tap focuses the
 *   anchor without `:focus-visible`, and a touch pointer cancels a show that is waiting. The text still reaches
 *   screen readers, because the tooltip describes its anchor.
 * - **When it hides.** When the pointer leaves the anchor and the tooltip (after 100 ms, and never while it is in the
 *   gap between them, so the pointer can move onto the tooltip and read it), when the anchor loses focus or is pressed,
 *   is removed, hidden or disabled, and on Esc. There is no timer that hides it.
 * - **Own bubble everywhere (S09-f).** The tooltip is `popover="hint"` where the browser has it, else `popover="manual"`,
 *   and never the `title` attribute. It writes its own mode, also over a `popover` attribute in server markup. With
 *   `manual` an Esc closes it through a listener of its own, and the browser may close an `auto` popover that is
 *   open under it in the same key press (a known limit of the fallback). In plain server
 *   markup write `<glass-tooltip popover>`, so the page hides the text before the element is upgraded; the React and Vue
 *   wrappers print it for you.
 * - **Association.** The tooltip gives itself an `id` (`glass-tooltip-<n>`) when it has none and adds that id to the
 *   `aria-describedby` of the anchor, next to the ids already there. The id leaves again when `for` changes or the
 *   tooltip disconnects. The description exists while the tooltip is closed. A `glass-button` anchor hands it to its
 *   inner button. Do not set `aria-describedby` on the anchor by script and expect it to keep a stale tooltip id.
 * - **Role.** `tooltip`, through the element internals.
 *
 * It is a plain CSS bubble (blur, border, shadow), not a `glass-surface`, and has no arrow and no sheet. Under Reduce
 * Transparency it is opaque, under Increase Contrast the border is strong, in forced colours it is `Canvas` with a
 * `CanvasText` border. Reduce Motion leaves the fade only; `motion="none"` has no transition. Placement and direction
 * work as in `glass-popover` (`start` and `end` follow `dir`).
 *
 * Fires no events of its own. The native `beforetoggle` and `toggle` come from the popover.
 *
 * @tagname glass-tooltip
 *
 * @slot - The text of the tooltip.
 *
 * @csspart panel - The box around the body.
 * @csspart body - The padded text box.
 * @cssstate reduced-transparency - Reduce Transparency is on (media query or the `transparency` setting). The bubble is opaque.
 * @cssstate more-contrast - Increase Contrast is on (media query or the `contrast` setting). The border is strong.
 *
 * @attr {'hint' | 'manual'} [popover=hint] Native popover mode. The element writes it itself (`hint`, or `manual` where the browser has no `hint`), also over an author value. The wrappers print `hint` in server markup, so the page hides the text until the element is upgraded.
 * @attr {string} for - Id of the anchor element, looked up in the root node of the tooltip. Property `htmlFor`.
 * @attr {'top' | 'bottom' | 'start' | 'end'} placement - Side of the anchor. Default `bottom`.
 *
 * @cssprop [--glass-tooltip-max-inline-size=var(--glass-tooltip-max-width)] - Widest the text may get before it wraps. Provisional 280px, not from the kit.
 */
export class GlassTooltip extends GlassPopoverBase {
  static tagName = 'glass-tooltip';

  /** `hint` where supported, else `manual`. Written over an author's `popover` attribute too. */
  static override popoverMode = 'hint' as const;
  static override forcePopoverMode = true;
  /** A tooltip never becomes a sheet. */
  static override sheetInCompact = false;
  /** No arrow: a help tag is a plain box. */
  static override arrow = false;
  /** Plain CSS, not a `glass-surface` (registry C4-09: glass no). */
  static override glass = false;
  /** No glass surface, button or icon inside. */
  static override dependencies = [];

  static override styles = [popoverStyles, tooltipStyles];

  readonly #preferences = new GlassPreferencesController(this);
  readonly #intent = new HoverIntentController(this, {
    show: () => this.#show(),
    hide: () => this.#hide(),
    isOpen: () => this.matches(':popover-open'),
  });

  /** The anchor that is wired now: its listeners, its `aria-describedby` and the popover anchor. */
  #anchor: Element | null = null;
  /** The id that was added to the anchor's `aria-describedby`. */
  #describedId = '';
  /** `requestAnimationFrame` id of the one retry when the anchor is not there yet. */
  #retry = 0;
  #warned = false;

  /** Id of the anchor element, looked up in the root node of the tooltip like `<label for>`. */
  @property({ attribute: 'for' })
  accessor htmlFor = '';

  override connectedCallback(): void {
    upgradeProperties(this, ['htmlFor']);
    super.connectedCallback();
    this.internals.role = 'tooltip';
    this.addEventListener('toggle', this.#onToggle);
    this.#warned = false;
    this.#wire();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener('toggle', this.#onToggle);
    cancelAnimationFrame(this.#retry);
    this.#retry = 0;
    this.#unwire();
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('reduced-transparency', this.#preferences.value.reducedTransparency);
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    // Also the first update: Lit applies a `for` that was set before the upgrade only then, so connect saw an empty one.
    if (changed.has('htmlFor') && this.isConnected) {
      this.#warned = false;
      this.#wire();
    }
  }

  protected override render() {
    return this.renderPanel(html`<slot></slot>`);
  }

  /** Looks the anchor up and moves everything (listeners, description, popover anchor) from the old one to it. */
  #wire(): void {
    cancelAnimationFrame(this.#retry);
    this.#retry = 0;
    const anchor = this.#lookup();
    if (anchor === this.#anchor) {
      if (!anchor && this.htmlFor) this.#retryOnce();
      return;
    }
    this.#unwire();
    if (!anchor) {
      if (this.htmlFor) this.#retryOnce();
      return;
    }
    this.#anchor = anchor;
    this.setAnchor(anchor);
    this.#intent.setAnchor(anchor);
    this.#describe(anchor);
  }

  #unwire(): void {
    const anchor = this.#anchor;
    if (!anchor) return;
    this.#intent.setAnchor(null);
    this.setAnchor(null);
    this.#undescribe(anchor);
    this.#anchor = null;
  }

  /** The anchor may be after the tooltip in the document, or added a moment later: look once more in the next frame, then warn. */
  #retryOnce(): void {
    this.#retry = requestAnimationFrame(() => {
      this.#retry = 0;
      const anchor = this.#lookup();
      if (anchor) this.#wire();
      else if (!this.#warned) {
        this.#warned = true;
        devWarn(`glass-tooltip: no element with id "${this.htmlFor}" in the same tree scope, so it has no anchor.`);
      }
    });
  }

  #lookup(): Element | null {
    if (!this.htmlFor) return null;
    const root = this.getRootNode() as Document | ShadowRoot;
    return 'getElementById' in root ? root.getElementById(this.htmlFor) : null;
  }

  /** Adds this tooltip's id to the `aria-describedby` of the anchor, keeping the ids that are there. */
  #describe(anchor: Element): void {
    if (!this.id) this.id = `glass-tooltip-${++idCount}`;
    this.#describedId = this.id;
    const tokens = (anchor.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
    if (!tokens.includes(this.id)) anchor.setAttribute('aria-describedby', [...tokens, this.id].join(' '));
  }

  #undescribe(anchor: Element): void {
    const tokens = (anchor.getAttribute('aria-describedby') ?? '').split(/\s+/).filter((token) => token && token !== this.#describedId);
    if (tokens.length > 0) anchor.setAttribute('aria-describedby', tokens.join(' '));
    else anchor.removeAttribute('aria-describedby');
    this.#describedId = '';
  }

  /**
   * Opened in the task the element was made in, before its first update: Lit applies the properties that were set before
   * the upgrade (`for`, `placement`) only in that update, so it runs now, and the anchor is looked up before the open.
   */
  override showPopover(...args: Parameters<HTMLElement['showPopover']>): void {
    if (!this.hasUpdated && this.isConnected) this.performUpdate();
    this.#wire();
    super.showPopover(...args);
  }

  #show(): void {
    if (!this.matches(':popover-open')) this.showPopover();
  }

  #hide(): void {
    if (this.matches(':popover-open')) this.hidePopover();
  }

  /** Tells the intent about every real open and close, whoever caused it (light dismiss, Esc, a script). */
  readonly #onToggle = (event: Event): void => {
    if ((event as ToggleEvent).newState === 'open') this.#intent.opened();
    else this.#intent.closed();
  };
}
