import { css, html, nothing, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { notifyNameText } from '../a11y/name-text';
import { GlassPreferencesController } from '../a11y/preferences';
import { isSettingExplicit, resolveSetting } from '../config/resolve';
import { GlassElement } from '../glass-element';
import type { GlassTextStyleName } from '../tokens/metrics';

/** Icon scale step (decision G5-2): small 0.8, medium 1, large 1.25 times the text style's font size. */
export type GlassIconScale = 'small' | 'medium' | 'large';

// The type lives with the token data. Re-exported so imports from here keep working.
export type { GlassTextStyleName };

/**
 * The icon box styles of {@link GlassIconBase}: size from `text-style` and `scale`, stroke width, the bold stroke under
 * Increase Contrast and the right-to-left mirror of `.base` (custom states `flip-rtl`, `dir-rtl`, `dir-ltr`,
 * `more-contrast`). Shared with other glyphs that are sized like an icon (the disclosure glyphs, S05).
 */
export const iconBoxStyles = css`
  :host {
    --glass-icon-text-size: var(--glass-font-body-size);
    --glass-icon-stroke-width: var(--glass-font-body-icon-stroke);
    --glass-icon-scale: var(--glass-icon-scale-medium);
    --glass-icon-size: calc(var(--glass-icon-text-size) * var(--glass-icon-scale));
    display: inline-block;
    box-sizing: border-box;
    inline-size: var(--glass-icon-size);
    block-size: var(--glass-icon-size);
    flex: none;
    vertical-align: middle;
    color: inherit;
  }
  :host([hidden]) {
    display: none;
  }
  :host([text-style='large-title']) {
    --glass-icon-text-size: var(--glass-font-large-title-size);
    --glass-icon-stroke-width: var(--glass-font-large-title-icon-stroke);
  }
  :host([text-style='title-1']) {
    --glass-icon-text-size: var(--glass-font-title-1-size);
    --glass-icon-stroke-width: var(--glass-font-title-1-icon-stroke);
  }
  :host([text-style='title-2']) {
    --glass-icon-text-size: var(--glass-font-title-2-size);
    --glass-icon-stroke-width: var(--glass-font-title-2-icon-stroke);
  }
  :host([text-style='title-3']) {
    --glass-icon-text-size: var(--glass-font-title-3-size);
    --glass-icon-stroke-width: var(--glass-font-title-3-icon-stroke);
  }
  :host([text-style='headline']) {
    --glass-icon-text-size: var(--glass-font-headline-size);
    --glass-icon-stroke-width: var(--glass-font-headline-icon-stroke);
  }
  :host([text-style='callout']) {
    --glass-icon-text-size: var(--glass-font-callout-size);
    --glass-icon-stroke-width: var(--glass-font-callout-icon-stroke);
  }
  :host([text-style='subheadline']) {
    --glass-icon-text-size: var(--glass-font-subheadline-size);
    --glass-icon-stroke-width: var(--glass-font-subheadline-icon-stroke);
  }
  :host([text-style='footnote']) {
    --glass-icon-text-size: var(--glass-font-footnote-size);
    --glass-icon-stroke-width: var(--glass-font-footnote-icon-stroke);
  }
  :host([text-style='caption-1']) {
    --glass-icon-text-size: var(--glass-font-caption-1-size);
    --glass-icon-stroke-width: var(--glass-font-caption-1-icon-stroke);
  }
  :host([text-style='caption-2']) {
    --glass-icon-text-size: var(--glass-font-caption-2-size);
    --glass-icon-stroke-width: var(--glass-font-caption-2-icon-stroke);
  }
  :host([scale='small']) {
    --glass-icon-scale: var(--glass-icon-scale-small);
  }
  :host([scale='large']) {
    --glass-icon-scale: var(--glass-icon-scale-large);
  }
  /* Increase Contrast (G24a-c): the bold stroke (2), like the bold text. After the text styles so it wins over them.
     A \`--glass-icon-stroke-width\` set from outside the shadow root still wins over this. */
  :host(:state(more-contrast)) {
    --glass-icon-stroke-width: var(--glass-font-headline-icon-stroke);
  }
  .base {
    display: block;
    inline-size: 100%;
    block-size: 100%;
  }
  /* Right-to-left from the page (:dir) unless the dir setting says ltr, or the dir setting says rtl on an ltr page. */
  :host(:state(flip-rtl):dir(rtl):not(:state(dir-ltr))) .base,
  :host(:state(flip-rtl):state(dir-rtl)) .base {
    transform: scaleX(-1);
  }
`;

/**
 * The explicit `dir` setting (attribute, area, `configure()`), or `undefined` when none is set. The custom states
 * `dir-rtl` and `dir-ltr` that {@link iconBoxStyles} reads follow it: an explicit setting wins over the page
 * direction; without one neither state is set and CSS `:dir()` decides, so a later change of the page direction is
 * followed live. Call it from `willUpdate`.
 */
export function explicitDir(element: GlassElement): string | undefined {
  return isSettingExplicit(element, 'dir') ? resolveSetting(element, 'dir') : undefined;
}

/**
 * Base class of the icon components (B5, D: P14). One wrapper tag per icon set (D: P15)
 * extends it and draws its icon in {@link renderIcon}.
 *
 * It is abstract and has no tag. The icon box is the text style's font size times the scale
 * (G5-2), set by the `text-style` and `scale` attributes. The box inherits the text colour.
 * The stroke width default for outline icons follows the text weight (G5-3) and is exposed
 * as `--glass-icon-stroke-width`.
 *
 * In right-to-left text the icon mirrors when it is a direction icon (G5-4): the subclass
 * says so with `flipsInRtl`, and the `flip-rtl` attribute overrides it. Without a `label`
 * the icon is decorative and hidden from assistive technology.
 *
 * @cssstate flip-rtl - The icon is set to mirror in right-to-left text. It mirrors only where the direction is `rtl`.
 * @cssstate more-contrast - Increase Contrast is on (media query or the `contrast` setting). Outline icons use the bold stroke width.
 * @cssstate dir-rtl - The `dir` setting is set explicitly (attribute, `<glass-config>` or `configure()`) to `rtl`.
 * @cssstate dir-ltr - The `dir` setting is set explicitly to `ltr`. Without an explicit `dir` setting neither state is set and the page direction decides.
 * @csspart base - The icon box.
 * @cssprop [--glass-icon-stroke-width] - Stroke width of outline icons, in icon units. Defaults to the text style's `--glass-font-<style>-icon-stroke`.
 * @cssprop [--glass-icon-size] - Width and height of the icon box (read only: set `text-style` and `scale`).
 *
 * @attr {'large-title' | 'title-1' | 'title-2' | 'title-3' | 'headline' | 'body' | 'callout' | 'subheadline' | 'footnote' | 'caption-1' | 'caption-2'} text-style - Text style that sets the icon size and stroke. Default `body`.
 * @attr {'small' | 'medium' | 'large'} scale - Size relative to the text style. Default `medium`.
 * @attr {string} flip-rtl - Absent: the icon's own default. `false`: never mirror. Any other value, also empty: mirror in right-to-left text.
 * @attr {string} label - Accessible name. When set the icon is an image with that name; when empty it is decorative.
 */
export abstract class GlassIconBase extends GlassElement {
  static override styles: CSSResultGroup = iconBoxStyles;

  /** Keeps Increase Contrast current: the browser media query and the `contrast` setting, live. */
  readonly #preferences = new GlassPreferencesController(this);

  /** Text style that sets the icon size and the default stroke width. */
  @property({ attribute: 'text-style', reflect: true })
  accessor textStyle: GlassTextStyleName = 'body';

  /** Size relative to the text style. */
  @property({ reflect: true })
  accessor scale: GlassIconScale = 'medium';

  /** Mirror override: unset follows the icon, `"false"` never mirrors, any other value mirrors in right-to-left text. */
  @property({ attribute: 'flip-rtl' })
  // `null` is what Lit sets when the attribute is removed.
  accessor flipRtl: string | null | undefined;

  /** Accessible name. Empty means a decorative icon. */
  @property()
  accessor label = '';

  /** Whether this icon mirrors in right-to-left text when `flip-rtl` is not set. Subclasses override it. */
  protected get flipsInRtl(): boolean {
    return false;
  }

  /** The mirror decision after the `flip-rtl` attribute is applied. */
  get resolvedFlipRtl(): boolean {
    if (this.flipRtl === null || this.flipRtl === undefined) return this.flipsInRtl;
    return this.flipRtl.trim().toLowerCase() !== 'false';
  }

  /** The icon drawing, placed in the icon box (`part="base"`). */
  protected abstract renderIcon(): TemplateResult | typeof nothing;

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('flip-rtl', this.resolvedFlipRtl);
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
    const dir = explicitDir(this);
    this.setCustomState('dir-rtl', dir === 'rtl');
    this.setCustomState('dir-ltr', dir === 'ltr');
    this.internals.role = this.label ? 'img' : null;
    this.internals.ariaLabel = this.label || null;
  }

  /** @internal The accessible name (none: the icon is decoration), for a row that computes its name from content. */
  _nameText(): string {
    return this.label || '';
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (changed.has('label')) notifyNameText(this);
  }

  protected override render(): TemplateResult {
    return html`<div class="base" part="base" aria-hidden="true">${this.renderIcon()}</div>`;
  }
}
