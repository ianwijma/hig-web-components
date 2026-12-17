import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import { styleMap } from 'lit/directives/style-map.js';
import { GlassPreferencesController } from '../../a11y/preferences';
import { GlassElement } from '../../glass-element';
import { alignRoll, type RollColumn, rollsUp } from '../../locale/numeric-roll';
import { resolveLocale } from '../../locale/resolve';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import type { GlassTextStyleName } from '../../tokens/metrics';
import { textStyles } from './text.styles';

/** Label colour steps of the `color` attribute. Absent means the colour is inherited. */
export type GlassTextColor = 'primary' | 'secondary' | 'tertiary' | 'quaternary';

/**
 * Characters that can change the order in which a text shows: right-to-left letters and Arabic-Indic digits (the Hebrew,
 * Arabic, Syriac, Thaana, N'Ko... blocks and the presentation forms), the marks LRM, RLM and ALM, and the bidi controls
 * (embeddings, overrides, isolates). In left-to-right text without any of them the order is the written order, so the
 * measuring copy in `#readsInOrder` is not needed.
 */
const MAY_REORDER = /[֐-ࣿ‎‏‪-‮⁦-⁩יִ-﷿ﹰ-﻿\u{10800}-\u{10FFF}\u{1E800}-\u{1EFFF}]/u;

/** One column of the roll as DOM: a still character, or a clipped column with the old and the new character. */
function buildColumn(column: RollColumn): Node {
  if (column.from === column.to) {
    const still = document.createElement('span');
    still.textContent = column.to;
    return still;
  }
  const cell = document.createElement('span');
  cell.className = 'cell';
  cell.setAttribute('part', 'digit');
  const old = document.createElement('span');
  old.className = 'old';
  old.textContent = column.from;
  const next = document.createElement('span');
  next.className = 'new';
  next.textContent = column.to;
  cell.append(old, next);
  return cell;
}

/**
 * Text in one of the 11 text styles. Size, line height, weight and tracking come from the `--glass-font-<style>-*`
 * tokens, so the platform, `textSizing` and `textScale` apply without extra code.
 *
 * The text stays in the light DOM: `<h1><glass-text text-style="large-title">` keeps its heading meaning, and
 * selection, find in page and copy work. The colour is inherited unless `color` or `--glass-text-color` is set, so
 * text on buttons, tinted fills and clear glass keeps the colour of its container. The font family is inherited too.
 * Under Increase Contrast the emphasized weight is used.
 *
 * With `numeric` the figures are tabular, and when the text changes the changed characters roll (up when the new
 * number is larger, down when it is smaller). The roll is an `aria-hidden` overlay. The real text stays in the
 * accessibility tree, hidden only by clipping, so it is read once and as a whole, and a copy gives the new value.
 * Several changes in one task roll once, a change during a roll starts from what is on screen, and a selection over
 * the text makes the change instant. There is no live region: add `aria-live` to the host to have the number spoken.
 *
 * @example
 * // <glass-text text-style="title-2" emphasized color="secondary">Recents</glass-text>
 *
 * @tagname glass-text
 *
 * @slot - The text.
 * @csspart base - The box that holds the text and carries its style.
 * @csspart digit - With `numeric`, a changing character while it rolls: one clipped column with the old and the new character.
 * @cssstate animating - The numeric roll is on screen. The text itself is clipped away and the overlay shows.
 * @cssstate more-contrast - Increase Contrast is on (media query or the `contrast` setting). The emphasized weight is used.
 * @cssstate line-limited - A `line-limit` is set. The text is a block that clips after that many lines.
 * @cssstate platform-ios - The resolved platform is iOS. The text style tokens are the iOS ones.
 * @cssstate platform-macos - The resolved platform is macOS. The text style tokens are the macOS ones.
 * @cssprop [--glass-text-color] - Text colour. Overrides the `color` attribute.
 *
 * @attr {'primary' | 'secondary' | 'tertiary' | 'quaternary'} color - Label colour step. Absent: the colour is inherited.
 * @attr {boolean} unselectable - The text cannot be selected (`user-select: none`, also the slotted markup). Absent: it can.
 * @attr {boolean} numeric - Tabular figures, and the changed digits roll when the text changes.
 */
export class GlassText extends GlassElement {
  static tagName = 'glass-text';

  static override styles = [textStyles];

  /** The roll of a changing number. Reduce Motion turns it into a cross-fade. `motion="none"` changes the text at once. */
  static motion: MotionMap = { state: { token: 'spring.snappy' } };

  readonly #motion = new MotionController(this);

  readonly #preferences = new GlassPreferencesController(this);

  /** Text style that sets size, line height, weight and tracking. */
  @property({ attribute: 'text-style', reflect: true })
  accessor textStyle: GlassTextStyleName = 'body';

  /** Use the emphasized weight of the text style. */
  @property({ type: Boolean, reflect: true })
  accessor emphasized = false;

  /** Label colour step. Absent: the colour is inherited. */
  @property({ reflect: true })
  accessor color: GlassTextColor | undefined;

  /** Number of lines before the text is cut off. 1 shows an ellipsis, more clamp the lines. Absent: no limit. */
  @property({ attribute: 'line-limit', type: Number })
  accessor lineLimit: number | undefined;

  /** Use the monospaced font. */
  @property({ type: Boolean, reflect: true })
  accessor monospaced = false;

  /** Turns text selection off (labels like Apple's). Absent: the text can be selected and copied, like normal web text (S03-s). */
  @property({ type: Boolean, reflect: true })
  accessor unselectable = false;

  /** Tabular figures, and a change of the number rolls its changed digits. */
  @property({ type: Boolean, reflect: true })
  accessor numeric = false;

  #observer: MutationObserver | undefined;
  /** The text of the host as of the last change. */
  #text = '';
  /** The columns of the roll on screen. Empty when nothing rolls. */
  #columns: RollColumn[] = [];
  /** Ends the callbacks of rolls that were replaced or cancelled. */
  #sequence = 0;

  /** The line limit when it is a whole number of 1 or more, otherwise none. */
  get #lines(): number | undefined {
    const limit = this.lineLimit;
    return typeof limit === 'number' && Number.isFinite(limit) && limit >= 1 ? Math.floor(limit) : undefined;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#syncObserver();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#observer?.disconnect();
    this.#observer = undefined;
    this.#settle();
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
    this.setCustomState('line-limited', this.#lines !== undefined);
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (changed.has('numeric')) this.#syncObserver();
    // Reduce Motion switched on mid-roll: the roll finishes as a fade, and stays one if it is switched off again.
    if (this.hasCustomState('animating') && this.hasCustomState('motion-reduced')) this.#overlay()?.classList.add('reduced');
  }

  /** Watches the light DOM while `numeric` is set (characterData for in-place edits, childList for replaced nodes). */
  #syncObserver(): void {
    if (this.numeric && this.isConnected) {
      if (this.#observer) return;
      this.#text = this.textContent ?? '';
      this.#observer = new MutationObserver(this.#onMutation);
      this.#observer.observe(this, { characterData: true, childList: true, subtree: true });
    } else {
      this.#observer?.disconnect();
      this.#observer = undefined;
      this.#settle();
    }
  }

  #overlay(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>('.overlay');
  }

  /** The text on screen now: per column the old character before the half of the roll, the new one after it. */
  #shownText(overlay: HTMLElement | null): string {
    const progress = overlay ? Number.parseFloat(getComputedStyle(overlay).getPropertyValue('--glass-text-roll')) : Number.NaN;
    const done = Number.isNaN(progress) || progress >= 0.5;
    return this.#columns.map((column) => (done ? column.to : column.from)).join('');
  }

  /** Ends the roll at once: the overlay goes, the real text shows again. */
  #settle(): void {
    this.#sequence += 1;
    if (this.#columns.length === 0 && !this.hasCustomState('animating')) return;
    this.#motion.stop();
    this.#columns = [];
    this.#overlay()?.replaceChildren();
    this.setCustomState('animating', false);
  }

  /** A selection that touches the text would sit on hidden text during the roll, so the change is instant then. */
  #selectionTouchesText(): boolean {
    const selection = globalThis.getSelection?.();
    if (!selection || selection.isCollapsed) return false;
    for (let index = 0; index < selection.rangeCount; index += 1) {
      if (selection.getRangeAt(index).intersectsNode(this)) return true;
    }
    return false;
  }

  /** True when the resolved direction of this element is right to left. */
  get #rtl(): boolean {
    return getComputedStyle(this).direction === 'rtl';
  }

  /**
   * True when the characters of a text show left to right in the order they are written, in the direction of this
   * element. The roll draws its columns in that order (the overlay is forced left to right), so it only looks like the
   * resting text when this is true: "-5" rests as "5-" in right to left text and "12 من 15" reorders its words. Measured
   * with a hidden copy of the text, so the answer is the browser's own bidi result, not a guess.
   */
  #readsInOrder(text: string): boolean {
    if (!MAY_REORDER.test(text) && !this.#rtl) return true;
    const base = this.renderRoot.querySelector<HTMLElement>('.base');
    if (!base) return false;
    const probe = document.createElement('span');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.setProperty('position', 'absolute');
    probe.style.setProperty('visibility', 'hidden');
    probe.style.setProperty('white-space', 'pre');
    probe.textContent = text;
    base.append(probe);
    try {
      const node = probe.firstChild as Text;
      const range = document.createRange();
      let previous = Number.NEGATIVE_INFINITY;
      let offset = 0;
      for (const character of text) {
        range.setStart(node, offset);
        range.setEnd(node, offset + character.length);
        offset += character.length;
        const rect = range.getBoundingClientRect();
        if (rect.width === 0) continue;
        if (rect.left < previous - 0.5) return false;
        previous = rect.left;
      }
      return true;
    } finally {
      probe.remove();
    }
  }

  /** One batch of changes (the callback runs once per task of changes): only the last one rolls, from what is on screen. */
  readonly #onMutation = (): void => {
    const overlay = this.#overlay();
    const next = this.textContent ?? '';
    const from = this.#columns.length > 0 ? this.#shownText(overlay) : this.#text;
    this.#text = next;
    if (from === next) {
      this.#settle();
      return;
    }
    if (
      !overlay ||
      from.trim() === '' ||
      next.trim() === '' ||
      this.#motion.modeFor('state') === 'none' ||
      this.#selectionTouchesText() ||
      !this.#readsInOrder(from) ||
      !this.#readsInOrder(next)
    ) {
      this.#settle();
      return;
    }
    const locale = resolveLocale(this);
    const columns = alignRoll(from, next, locale);
    const sequence = ++this.#sequence;
    this.#columns = columns;
    overlay.classList.toggle('down', !rollsUp(from, next, locale));
    // The mode is latched for this roll: Reduce Motion switched off mid-roll waits for the next change.
    overlay.classList.toggle('reduced', this.#motion.modeFor('state') === 'reduced');
    overlay.replaceChildren(...columns.map(buildColumn));
    this.setCustomState('animating', true);
    void this.#motion.run('state', { '--glass-text-roll': 1 }, { target: overlay, from: { '--glass-text-roll': 0 } }).then(() => {
      if (sequence === this.#sequence) this.#settle();
    });
  };

  protected override render(): TemplateResult {
    const lines = this.#lines;
    return html`<span
      class=${classMap({ base: true, single: lines === 1, multi: lines !== undefined && lines > 1 })}
      part="base"
      style=${styleMap(lines !== undefined && lines > 1 ? { '--_glass-text-lines': String(lines) } : {})}
      ><span class="text"><slot></slot></span
      >${this.numeric ? html`<span class="overlay" aria-hidden="true"></span>` : nothing}</span
    >`;
  }
}
