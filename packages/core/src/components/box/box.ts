import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassLabelController } from '../../a11y/label';
import { GlassPreferencesController } from '../../a11y/preferences';
import { GlassElement } from '../../glass-element';
import type { MotionMap } from '../../motion/motion-map';
import { boxStyles } from './box.styles';

/**
 * A titled group of content with a background (C3-10), like SwiftUI's `GroupBox`. It wraps a real `<fieldset
 * part="base">` in its shadow root, so assistive technology finds a group named by its title. The title is a
 * `<legend part="title">`. It is not a form control: it holds nothing of a form and has no value.
 *
 * The title is the `label` attribute or an element in the `label` slot (the slot wins). It is not called `title`: that is
 * a global HTML attribute and would show a tooltip over the whole box. Without a title there is no legend, and the box is
 * still a group (name it with `aria-label` or `aria-labelledby` on the host).
 *
 * iOS: a rounded box in the grouped secondary background with the title inside, on top. macOS: the title sits above the
 * box and the content has a subtle fill with a small radius. The padding, radius and colour are tokens, and the box does
 * not nest a second background: put plain content in it. Under Reduce Transparency the macOS fill is opaque, under
 * Increase Contrast the box gets a thin outline, and forced colours draw it with `Canvas` and a `CanvasText` outline.
 * It is not glass and does not move.
 *
 * @example
 * // <glass-box label="Account"><p>Signed in as Sam.</p></glass-box>
 * // <glass-box><span slot="label">Notes <em>(3)</em></span>...</glass-box>
 *
 * @tagname glass-box
 *
 * @slot - The content of the box.
 * @slot label - The title. Wins over the `label` attribute.
 * @csspart base - The `<fieldset>`. On iOS it draws the background.
 * @csspart title - The `<legend>` with the title. Not rendered without a title.
 * @csspart content - The wrapper of the default slot. On macOS it draws the background.
 * @cssstate platform-ios - The resolved platform is iOS. The title sits inside the box.
 * @cssstate platform-macos - The resolved platform is macOS. The title sits above the box.
 * @cssstate more-contrast - Increase Contrast is on (media query or the `contrast` setting). The box has an outline.
 * @cssstate reduced-transparency - Reduce Transparency is on (media query or the `transparency` setting). The macOS fill is opaque.
 *
 * @cssprop {<color>} [--glass-box-background] - Fill of the box. Default: the grouped secondary background (iOS), a quaternary fill (macOS).
 * @cssprop {<length>} [--glass-box-radius=var(--glass-radius-box)] - Corner radius.
 * @cssprop {<length>} [--glass-box-padding=var(--glass-space-box-padding)] - Space between the box edge and the content.
 *
 * @attr {string} label - The title of the box. The `label` slot wins.
 * @attr {string} aria-label - The accessible name of the group when there is no visible title.
 * @attr {string} aria-labelledby - Id of the element that names the group.
 */
export class GlassBox extends GlassElement {
  static tagName = 'glass-box';

  static override styles = [boxStyles];

  /** A box does not move (registry C3-10: none). */
  static motion: MotionMap = {};

  readonly #preferences = new GlassPreferencesController(this);

  #hasLabelSlot = false;
  #observer: MutationObserver | undefined;

  constructor() {
    super();
    // `aria-label`, `aria-labelledby` and `aria-describedby` of the host name and describe the group; the legend names it otherwise.
    new GlassLabelController(this, () => this.renderRoot?.querySelector('fieldset[part="base"]'));
  }

  /** The title. An element in the `label` slot wins. Not `title`: that is a global attribute with a tooltip. */
  @property({ reflect: true })
  accessor label = '';

  override connectedCallback(): void {
    super.connectedCallback();
    this.#readLabelSlot();
    if (typeof MutationObserver !== 'undefined') {
      this.#observer = new MutationObserver(() => this.#readLabelSlot());
      this.#observer.observe(this, { childList: true, subtree: true, attributes: true, attributeFilter: ['slot'] });
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#observer?.disconnect();
    this.#observer = undefined;
  }

  /** True when a direct child sits in the `label` slot. */
  #readLabelSlot(): void {
    const has = [...this.children].some((child) => child.getAttribute('slot') === 'label');
    if (has === this.#hasLabelSlot) return;
    this.#hasLabelSlot = has;
    this.requestUpdate();
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    const { moreContrast, reducedTransparency } = this.#preferences.value;
    this.setCustomState('more-contrast', moreContrast);
    this.setCustomState('reduced-transparency', reducedTransparency);
  }

  protected override render(): TemplateResult {
    // `label` is null when the attribute was removed (Lit).
    const text = (this.label ?? '').trim();
    const legend =
      this.#hasLabelSlot || text
        ? html`<legend part="title"><slot name="label">${text}</slot></legend>`
        : nothing;
    return html`<fieldset part="base">${legend}<div part="content"><slot></slot></div></fieldset>`;
  }
}
