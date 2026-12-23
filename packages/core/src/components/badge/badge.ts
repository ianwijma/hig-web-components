import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { announce } from '../../a11y/announce';
import { isHiddenFromAssistiveTech } from '../../a11y/aria';
import { notifyNameText } from '../../a11y/name-text';
import { GlassPreferencesController } from '../../a11y/preferences';
import { devWarn } from '../../config/dev';
import { explicitDir } from '../../bases/icon-base';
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

/** The limit when `max` is empty, not a number or below 1 (S05-g). */
const DEFAULT_MAX = 99;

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
 * @cssstate anchored - The default slot has content, so the badge overhangs its top inline-end corner.
 * @cssstate dir-rtl - The `dir` setting is set explicitly (attribute, `<glass-config>` or `configure()`) to `rtl`. The badge sits at the left corner.
 * @cssstate dir-ltr - The `dir` setting is set explicitly to `ltr`. Without an explicit `dir` setting neither state is set and the page direction decides.
 * @cssstate more-contrast - Increase Contrast is on (media query or the `contrast` setting). A plain badge uses the primary label colour.
 * @cssstate platform-ios - The resolved platform is iOS. The badge is 16 / 20 / 24 high.
 * @cssstate platform-macos - The resolved platform is macOS. The badge is 14 / 16 / 20 high.
 *
 * @attr {number} count - The number to show. Not set, empty or not a number (`NaN`, "abc"): no number, so a dot. 0 or less shows nothing, above `max` (also `Infinity`) shows the limit with a plus.
 * @attr {string} text - A short text such as "New". It wins over `count`.
 * @attr {number} max - The highest number shown as it is. Default 99 (S05-g). Empty, not a number or below 1: 99.
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting). `reduced`: the pop is a fade. `none`: no animation.
 * @attr {string} motion-state - Motion override of the pop when the content changes (setting).
 * @attr {string} motion-enter - Motion override of the grow-in when the badge gets content (setting).
 * @attr {string} motion-exit - Motion override of the shrink-out when the badge loses its content (setting).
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
  /** Counts the exit runs and every start of content: only the newest owner of the badge may clear it. */
  #owner = 0;
  #warnedDot = false;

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

  /**
   * The highest number shown as it is (S05-g). Default 99. `Infinity` (property, or the attribute "Infinity") means no limit.
   * A fractional value is rounded down (9.5 shows "9+"). Empty, not a number, or below 1 gives 99.
   */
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
    // A property can hold anything: "", "abc" and NaN are "no number", like the attribute.
    const raw = this.count as unknown;
    const count = raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '') ? NaN : Number(raw);
    if (Number.isNaN(count)) return { kind: 'dot', text: '' };
    if (count <= 0) return EMPTY;
    const locale = resolveLocale(this);
    const limit = Number(this.max);
    const max = limit === Infinity ? Infinity : Number.isFinite(limit) && limit >= 1 ? Math.floor(limit) : DEFAULT_MAX;
    if (count > max) return { kind: 'number', text: `${formatNumber(max, locale)}+` };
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
    // An explicit `dir` setting decides the corner, whatever the page direction is (like the glyphs).
    const dir = explicitDir(this);
    this.setCustomState('dir-rtl', dir === 'rtl');
    this.setCustomState('dir-ltr', dir === 'ltr');
  }

  /** @internal The text of the anchored content and of the badge (its `label`, else what it shows), for a row's name. */
  _nameText(content: string): string {
    // A badge that shows nothing (a count of 0 or less) adds nothing, not even its label.
    const shown = this.#compute();
    if (shown.kind === 'empty') return content;
    return `${content} ${this.label || shown.text}`;
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (changed.has('count') || changed.has('text') || changed.has('max') || changed.has('label')) notifyNameText(this);
    const target = this.#target;
    // Once per badge, also when the dot only appears later (the count is removed).
    if (!this.#warnedDot && target.kind === 'dot' && !this.label && this.getAttribute('aria-hidden') !== 'true') {
      this.#warnedDot = true;
      devWarn(
        '<glass-badge> shows a dot without a label, so it says nothing to assistive technology. Set label="..." to name it, or aria-hidden="true" when it is decoration.',
      );
    }
    const badge = this.renderRoot.querySelector<HTMLElement>('.badge') ?? undefined;
    if (this.#ready) {
      const contentChanged = target.kind !== this.#lastTarget.kind || target.text !== this.#lastTarget.text;
      if (contentChanged && badge) this.#animate(target, badge);
      // One announcement for everything that changed in this update (Lit batches the properties).
      // A hidden badge says nothing, and the change is not announced later when it is shown again (the last values are kept below).
      if (this.label && this.isConnected && (this.label !== this.#lastLabel || contentChanged) && !isHiddenFromAssistiveTech(this)) {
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
    const owner = ++this.#owner;
    if (target.kind === 'empty') {
      void this.#exit(badge, owner);
    } else if (previous.kind === 'empty') {
      // A new capsule starts from nothing. One that is still shrinking out grows back from where it is.
      const fresh = badge !== this.#lastBadge;
      const mode = this.#motion.modeFor('enter');
      const from: MotionValues | undefined = !fresh ? undefined : mode === 'full' ? { scale: 0, opacity: 0 } : mode === 'reduced' ? { opacity: 0 } : undefined;
      void this.#motion.run('enter', { scale: 1, opacity: 1 }, { target: badge, ...(from && { from }) });
    } else {
      const mode = this.#motion.modeFor('state');
      // A pop that interrupts a grow-in or a shrink-out goes on from where the badge is: no jump to the start value.
      const moving = this.#motion.isRunning('enter') || this.#motion.isRunning('exit');
      const from: MotionValues | undefined = moving ? undefined : mode === 'full' ? { scale: POP_SCALE_FROM } : mode === 'reduced' ? { opacity: POP_OPACITY_FROM } : undefined;
      void this.#motion.run('state', { scale: 1, opacity: 1 }, { target: badge, ...(from && { from }) });
    }
  }

  async #exit(badge: HTMLElement, owner: number): Promise<void> {
    await this.#motion.run('exit', { scale: 0, opacity: 0 }, { target: badge });
    // However the run ended (finished, motion turned to none, stopped, disconnected), the badge is empty now, unless a newer change owns it.
    if (owner === this.#owner && this.#target.kind === 'empty') {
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
          : html`<span class="text kind-${shown.kind}" part="text" aria-hidden=${ifDefined(label ? 'true' : undefined)}>${shown.text}</span>`}${label
          ? html`<span class="label">${label}</span>`
          : nothing}</span>`
      : nothing}`;
  }
}
