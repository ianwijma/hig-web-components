import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { announce } from '../../a11y/announce';
import { GlassPreferencesController } from '../../a11y/preferences';
import { devWarn } from '../../config/dev';
import { GlassElement } from '../../glass-element';
import { formatNumber } from '../../locale/format';
import { resolveLocale } from '../../locale/resolve';
import { MotionController, type MotionValues } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { badgeStyles } from './badge.styles';

/** The size steps of a badge (S05-c). Not the control size setting. */
export type GlassBadgeSize = 'small' | 'medium' | 'large';

/** The two looks of a badge (S05-e). */
export type GlassBadgeVariant = 'red' | 'plain';

/** Scale a badge starts from when its content changes: a small pop (full motion). */
const POP_SCALE_FROM = 0.8;

/** Opacity a badge starts from when its content changes under Reduce Motion: a fade instead of the pop. */
const POP_OPACITY_FROM = 0.4;

/** What a badge shows. `empty` shows nothing. */
interface Shown {
  readonly kind: 'text' | 'number' | 'dot' | 'empty';
  readonly text: string;
}

const EMPTY: Shown = { kind: 'empty', text: '' };

/**
 * A small badge for a count, a short text or a dot, on an icon, a button, an avatar or in a row (S05-i).
 * It is an extra (SwiftUI badge), not a kit component, and it has no glass.
 *
 * What shows: a `text` ("New") if there is one, else the `count`, else a dot. A count of 0 or less shows nothing
 * (S05-g), a count above `max` shows the limit with a plus ("99+"), and digits follow the locale. Content in the
 * default slot is what the badge sits on: the badge then overhangs the top inline-end corner by half its height, and
 * a longer number grows inward (S05-d). It mirrors in right-to-left text. Without slotted content it sits inline.
 *
 * `variant="red"` (default) is Apple's red with white text, the same exception as the filled buttons (S05-f, G24b-s).
 * `variant="plain"` has no fill and grey text, for counts in rows (S05-e). `size` is `small`, `medium` or `large`
 * (iOS 16 / 20 / 24, macOS 14 / 16 / 20, S05-c).
 *
 * The library ships no text, so the app gives the complete accessible text as `label` ("3 unread messages", S05-h). With
 * a label the visible text is hidden from assistive technology and the label is read in its place, so a parent button's
 * name includes it; every change of the label or of what shows is announced politely. Without a label the visible text is
 * read as it is, nothing is announced, and a dot says nothing: a development build warns about a dot with neither a `label`
 * nor `aria-hidden="true"` on the host.
 *
 * A change of the content pops the badge; a badge that gets content grows in and one that loses it shrinks out. Under
 * Reduce Motion the pop is a fade, `motion="none"` shows no animation. Nothing animates on the first render. A tap on a
 * badge that overhangs a control goes to the control.
 *
 * @example
 * // <glass-badge count="3" label="3 unread messages"><glass-tabler-icon label="Mail"></glass-tabler-icon></glass-badge>
 *
 * @tagname glass-badge
 *
 * @slot - What the badge sits on: an icon, a button, an avatar. Empty: the badge sits inline.
 *
 * @csspart badge - The capsule (or the dot).
 * @csspart text - The visible number or text. Not there for a dot.
 * @cssstate empty - Nothing is shown (the count is 0 or less), after the exit animation has finished.
 * @cssstate dot - The badge shows a dot.
 * @cssstate single - The badge shows one character. It has no side padding, so it is a circle (a digit plus the padding can be wider than the height).
 * @cssstate anchored -The default slot has content, so the badge overhangs its top inline-end corner.
 * @cssstate more-contrast - Increase Contrast is on (media query or the `contrast` setting). A plain badge uses the primary label colour.
 * @cssstate platform-ios - The resolved platform is iOS. The badge is 16 / 20 / 24 high.
 * @cssstate platform-macos - The resolved platform is macOS. The badge is 14 / 16 / 20 high.
 *
 * @attr {number} count - The number to show. Not set: no number. 0 or less shows nothing, above `max` shows the limit with a plus.
 * @attr {string} text - A short text such as "New". It wins over `count`.
 * @attr {number} max - The highest number shown as it is. Default 99 (S05-g).
 * @attr {'small' | 'medium' | 'large'} size - Size of the badge (S05-c). Default medium.
 * @attr {'red' | 'plain'} variant - The look (S05-e). Default red.
 * @attr {string} label - The complete accessible text, supplied by the app (S05-h). It replaces the visible text for assistive technology and is announced when it or the content changes.
 *
 * @cssprop [--glass-color-red-solid] - Fill of the red badge.
 */
export class GlassBadge extends GlassElement {
  static tagName = 'glass-badge';

  static override styles = [badgeStyles];

  /** A change of the content pops (`state`), content that comes grows in (`enter`) and content that goes shrinks out (`exit`). */
  static motion: MotionMap = {
    state: { token: 'spring.bouncy', interruptible: true },
    enter: { token: 'spring.bouncy', interruptible: true },
    exit: { token: 'spring.snappy', interruptible: true },
  };

  readonly #motion = new MotionController(this);
  readonly #preferences = new GlassPreferencesController(this);

  /** What the setting says to show now. */
  #target: Shown = EMPTY;
  /** What is rendered. Differs from `#target` only while the exit animation runs (the old text stays), then it is `undefined`. */
  #shown: Shown | undefined;
  /** True after the first update: from then on a change is animated and announced. */
  #ready = false;
  #lastTarget: Shown = EMPTY;
  #lastLabel = '';
  #lastBadge: HTMLElement | undefined;

  /** The number to show. Not set (or `NaN`, or the attribute removed): no number. */
  @property({
    type: Number,
    converter: {
      fromAttribute: (value: string | null): number | undefined => (value === null || value.trim() === '' ? undefined : Number(value)),
    },
  })
  accessor count: number | undefined;

  /** A short text such as "New". It wins over `count`. */
  @property()
  accessor text = '';

  /** The highest number shown as it is (S05-g). */
  @property({ type: Number })
  accessor max = 99;

  /** Size of the badge (S05-c). Not the control size setting. */
  @property({ reflect: true })
  accessor size: GlassBadgeSize = 'medium';

  /** The look (S05-e). */
  @property({ reflect: true })
  accessor variant: GlassBadgeVariant = 'red';

  /** The complete accessible text, supplied by the app (S05-h). */
  @property()
  accessor label = '';

  /** The rules of what shows (S05-g, S05-i). */
  #compute(): Shown {
    const text = this.text.trim();
    if (text !== '') return { kind: 'text', text };
    const count = this.count;
    if (count === undefined || count === null || Number.isNaN(count)) return { kind: 'dot', text: '' };
    if (count <= 0) return EMPTY;
    const locale = resolveLocale(this);
    if (count > this.max) return { kind: 'number', text: `${formatNumber(this.max, locale)}+` };
    return { kind: 'number', text: formatNumber(count, locale) };
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    const target = this.#compute();
    this.#target = target;
    if (target.kind !== 'empty') this.#shown = target;
    else if (!this.#ready) this.#shown = undefined;
    // Else: nothing to show, but an exit animation may still run on the old content. It removes it when it ends.
    this.setCustomState('empty', this.#shown === undefined);
    this.setCustomState('dot', this.#shown?.kind === 'dot');
    this.setCustomState('single', this.#shown !== undefined && this.#shown.kind !== 'dot' && [...this.#shown.text].length === 1);
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
  }

  protected override firstUpdated(changed: PropertyValues): void {
    super.firstUpdated(changed);
    if (this.#target.kind === 'dot' && !this.label && this.getAttribute('aria-hidden') !== 'true') {
      devWarn(
        '<glass-badge> shows a dot without a label, so it says nothing to assistive technology. Set label="..." to name it, or aria-hidden="true" when it is decoration.',
      );
    }
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    const target = this.#target;
    const badge = this.renderRoot.querySelector<HTMLElement>('.badge') ?? undefined;
    if (this.#ready) {
      const contentChanged = target.kind !== this.#lastTarget.kind || target.text !== this.#lastTarget.text;
      if (contentChanged && badge) this.#animate(target, badge);
      // One announcement for everything that changed in this update (Lit batches the properties).
      if (this.label && this.isConnected && (this.label !== this.#lastLabel || contentChanged)) {
        announce(this.label, { politeness: 'polite' });
      }
    }
    this.#ready = true;
    this.#lastTarget = target;
    this.#lastLabel = this.label;
    this.#lastBadge = badge;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // An exit that a disconnect cut short left the old content behind.
    if (this.#ready && this.#target.kind === 'empty' && this.#shown) {
      this.#shown = undefined;
      this.requestUpdate();
    }
  }

  /** Marks the default slot as holding something: elements, or text that is not only white space. */
  readonly #onSlotChange = (event: Event): void => {
    const nodes = (event.target as HTMLSlotElement).assignedNodes({ flatten: true });
    const anchored = nodes.some((node) => node.nodeType === Node.ELEMENT_NODE || (node.nodeType === Node.TEXT_NODE && node.textContent!.trim() !== ''));
    this.setCustomState('anchored', anchored);
  };

  /** Pop, grow in or shrink out, by what the content did. Fast changes interrupt each other and the last one wins. */
  #animate(target: Shown, badge: HTMLElement): void {
    const previous = this.#lastTarget;
    if (target.kind === 'empty') {
      void this.#exit(badge);
    } else if (previous.kind === 'empty') {
      // A new capsule starts from nothing. One that is still shrinking out grows back from where it is.
      const fresh = badge !== this.#lastBadge;
      const mode = this.#motion.modeFor('enter');
      const from: MotionValues | undefined = !fresh ? undefined : mode === 'full' ? { scale: 0, opacity: 0 } : mode === 'reduced' ? { opacity: 0 } : undefined;
      void this.#motion.run('enter', { scale: 1, opacity: 1 }, { target: badge, ...(from && { from }) });
    } else {
      const mode = this.#motion.modeFor('state');
      const from: MotionValues | undefined = mode === 'full' ? { scale: POP_SCALE_FROM } : mode === 'reduced' ? { opacity: POP_OPACITY_FROM } : undefined;
      void this.#motion.run('state', { scale: 1, opacity: 1 }, { target: badge, ...(from && { from }) });
    }
  }

  async #exit(badge: HTMLElement): Promise<void> {
    const finished = await this.#motion.run('exit', { scale: 0, opacity: 0 }, { target: badge });
    // A run that something else took over (the count is back) did not finish: the content stays.
    if (finished && this.#target.kind === 'empty') {
      this.#shown = undefined;
      this.requestUpdate();
    }
  }

  protected override render(): TemplateResult {
    const shown = this.#shown;
    const label = this.label;
    // While the exit animation runs the old content is still there, but assistive technology must not read it.
    const gone = this.#target.kind === 'empty';
    return html`<slot @slotchange=${this.#onSlotChange}></slot>${shown
      ? html`<span class="badge" part="badge" aria-hidden=${ifDefined(gone ? 'true' : undefined)}>${shown.kind === 'dot'
          ? nothing
          : html`<span class="text" part="text" aria-hidden=${ifDefined(label ? 'true' : undefined)}>${shown.text}</span>`}${label
          ? html`<span class="label">${label}</span>`
          : nothing}</span>`
      : nothing}`;
  }
}
