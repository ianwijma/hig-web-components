import { css, html, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassPreferencesController } from '../a11y/preferences';
import { GlassElement } from '../glass-element';
import { MotionController } from '../motion/motion-controller';
import type { MotionMap } from '../motion/motion-map';
import { explicitDir, iconBoxStyles, type GlassIconScale, type GlassTextStyleName } from './icon-base';

/** The chevron, pointing to the inline end (Tabler "chevron-right", MIT). The subclass angles turn it. */
const CHEVRON_PATH = 'M9 6l6 6l-6 6';

const glyphStyles = css`
  .base {
    position: relative;
  }
  .glyph {
    position: absolute;
    inset: 0;
    display: block;
    inline-size: 100%;
    block-size: 100%;
    overflow: visible;
    fill: none;
    stroke: currentColor;
    stroke-width: var(--glass-icon-stroke-width);
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  /* The ghost is the old angle of a Reduce Motion crossfade: invisible until a run fades it out. */
  .ghost {
    opacity: 0;
  }
`;

/**
 * Base class of the disclosure glyphs (S05): a stroked chevron that turns between a closed and an open angle. The
 * subclass names the two angles (`closedAngle`, `openAngle`, degrees, applied to a chevron that points to the inline
 * end) and a tag.
 *
 * The glyph is only a drawing. It is not interactive and always hidden from assistive technology: the control that
 * owns it (a button, a summary, a row) carries `aria-expanded`, not the glyph. It is sized like an icon (`text-style`,
 * `scale`) and drawn with the text colour (`currentColor`). It is a direction glyph, so the box mirrors in
 * right-to-left text. The turn is on the drawing inside the box, so it stays visually right: a triangle that points left
 * when closed turns counter-clockwise to down in right-to-left text.
 *
 * Changing `open` turns the glyph with an interruptible spring (a toggle in mid-turn goes back from where it is). Under
 * Reduce Motion the glyph jumps to the new angle and the old angle fades out while the new one fades in. `motion="none"`
 * jumps. The first render never animates.
 *
 * @cssstate flip-rtl - The glyph mirrors in right-to-left text (always set: it is a direction glyph).
 * @cssstate more-contrast - Increase Contrast is on (media query or the `contrast` setting). The stroke is the bold width.
 * @cssstate dir-rtl - The `dir` setting is set explicitly (attribute, `<glass-config>` or `configure()`) to `rtl`.
 * @cssstate dir-ltr - The `dir` setting is set explicitly to `ltr`. Without an explicit `dir` setting neither state is set and the page direction decides.
 * @cssstate open - The glyph is in its open state.
 * @csspart base - The glyph box (mirrored in right-to-left text).
 * @cssprop [--glass-icon-stroke-width] - Stroke width, in glyph units. Defaults to the text style's `--glass-font-<style>-icon-stroke`.
 * @cssprop [--glass-icon-size] - Width and height of the glyph box (read only: set `text-style` and `scale`).
 *
 * @attr {boolean} open - The glyph shows its open state.
 * @attr {'large-title' | 'title-1' | 'title-2' | 'title-3' | 'headline' | 'body' | 'callout' | 'subheadline' | 'footnote' | 'caption-1' | 'caption-2'} text-style - Text style that sets the glyph size and stroke. Default `body`.
 * @attr {'small' | 'medium' | 'large'} scale - Size relative to the text style. Default `medium`.
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 */
export abstract class GlassDisclosureGlyphBase extends GlassElement {
  static override styles: CSSResultGroup = [iconBoxStyles, glyphStyles];

  /** The turn is an interruptible spring on the `rotate` channel of the glyph. */
  static motion: MotionMap = { state: { token: 'spring.snappy', interruptible: true } };

  readonly #motion = new MotionController(this);
  readonly #preferences = new GlassPreferencesController(this);

  /** The `open` value the glyph shows now: undefined before the first render. */
  #shown: boolean | undefined;

  /** The glyph is open. */
  @property({ type: Boolean, reflect: true })
  accessor open = false;

  /** Text style that sets the glyph size and stroke width. */
  @property({ attribute: 'text-style', reflect: true })
  accessor textStyle: GlassTextStyleName = 'body';

  /** Size relative to the text style. */
  @property({ reflect: true })
  accessor scale: GlassIconScale = 'medium';

  /** Angle of the closed glyph, in degrees. A chevron that points to the inline end is at 0. */
  protected abstract get closedAngle(): number;

  /** Angle of the open glyph, in degrees. */
  protected abstract get openAngle(): number;

  #angleOf(open: boolean): number {
    return open ? this.openAngle : this.closedAngle;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    // A direction glyph: it mirrors in right-to-left text.
    this.setCustomState('flip-rtl', true);
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
    const dir = explicitDir(this);
    this.setCustomState('dir-rtl', dir === 'rtl');
    this.setCustomState('dir-ltr', dir === 'ltr');
    this.setCustomState('open', this.open);
    this.internals.ariaHidden = 'true';
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    const glyph = this.renderRoot.querySelector<HTMLElement>('.main');
    const ghost = this.renderRoot.querySelector<HTMLElement>('.ghost');
    if (!glyph || !ghost) return;
    const open = this.open;
    if (this.#shown === undefined) {
      // First render: the final angle is written at once. `from` equals the target, so nothing runs.
      this.#shown = open;
      const angle = this.#angleOf(open);
      void this.#motion.run('state', { rotate: angle }, { target: glyph, from: { rotate: angle } });
      return;
    }
    if (open === this.#shown) return;
    this.#shown = open;
    const reduced = this.#motion.modeFor('state') === 'reduced';
    // The ghost keeps the old angle for the crossfade, so read it before the glyph moves.
    const old = this.#motion.current('rotate', glyph) ?? this.#angleOf(!open);
    void this.#motion.run('state', { rotate: this.#angleOf(open) }, { target: glyph });
    if (reduced) {
      this.#motion.track({ rotate: old }, { target: ghost });
      void this.#motion.run('state', { opacity: 0 }, { target: ghost, from: { opacity: 1 } });
      void this.#motion.run('state', { opacity: 1 }, { target: glyph, from: { opacity: 0 } });
    } else {
      // Not a Reduce Motion run: no crossfade, the glyph is whole.
      this.#motion.track({ opacity: 0 }, { target: ghost });
      this.#motion.track({ opacity: 1 }, { target: glyph });
    }
  }

  protected override render(): TemplateResult {
    return html`<div class="base" part="base" aria-hidden="true">
      <svg class="ghost glyph" viewBox="0 0 24 24"><path d=${CHEVRON_PATH}></path></svg>
      <svg class="glyph main" viewBox="0 0 24 24"><path d=${CHEVRON_PATH}></path></svg>
    </div>`;
  }
}
