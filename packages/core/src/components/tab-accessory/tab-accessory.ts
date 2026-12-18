import { html, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { findTabOwner } from '../../bases/tab-item-base';
import { GlassElement, type GlassPlatform } from '../../glass-element';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { GlassSurface } from '../surface/surface';
import { tabAccessoryStyles } from './tab-accessory.styles';

/** Scale the accessory starts from when it moves between above the bar and beside it: a small settle (full motion). */
const SETTLE_SCALE_FROM = 0.94;

/** Opacity the accessory starts from when it moves: under Reduce Motion the scale jumps and this fade remains. */
const SETTLE_OPACITY_FROM = 0.4;

/**
 * The bottom accessory of a tab bar (C5-10): a glass capsule above the bar for something that belongs to every tab, such
 * as a mini player. Put it inside a `glass-tab-bar` with `slot="accessory"` and fill it with any content.
 *
 * It is a `<section part="base">`. With a `label` the section is a named region landmark; without one it is a plain
 * container, so a mini player that is not a landmark does not add one (D: Q18).
 *
 * The accessory follows the bar. When the bar is minimised the bar sets `:state(inline)`: the accessory moves beside the
 * compact bar (Apple's inline placement) and shows in the compact height; when the bar is restored it returns above it.
 * It sits inside the bar, so it is hidden with it: the `hidden` attribute of the bar hides the accessory too. Under Reduce
 * Motion the move is a fade. {@link exit} removes the accessory with an exit animation.
 *
 * @example
 * // <glass-tab-bar aria-label="Sections">
 * //   <glass-tab-accessory slot="accessory" label="Now playing">Song title</glass-tab-accessory>
 * //   <glass-tab-bar-item>Library</glass-tab-bar-item>
 * // </glass-tab-bar>
 *
 * @tagname glass-tab-accessory
 *
 * @slot - The content of the accessory, for example a mini player.
 * @csspart base - The `<section>` that holds the content.
 * @csspart surface - The glass surface behind the content.
 * @cssstate inline - The bar is minimised: the accessory sits beside the compact bar.
 * @cssstate platform-ios - The resolved platform is iOS.
 * @cssstate platform-macos - The resolved platform is macOS.
 */
export class GlassTabAccessory extends GlassElement {
  static tagName = 'glass-tab-accessory';

  /** @internal The elements the template uses. `define(GlassTabAccessory)` registers them first (G26-e). */
  static dependencies = [GlassSurface];

  static override styles = [tabAccessoryStyles];

  /** `enter` and `exit` fade the accessory in and out (a scale that jumps under Reduce Motion), `scroll` is the move between above the bar and beside it. */
  static motion: MotionMap = {
    enter: { token: 'spring.smooth' },
    exit: { token: 'spring.smooth' },
    scroll: { token: 'spring.smooth' },
  };

  readonly #motion = new MotionController(this);
  #enters = false;

  /** The accessible name. With it the section is a region landmark; without it the section has no role. */
  @property({ reflect: true })
  accessor label = '';

  /** The platform in use. An accessory without its own `platform` takes the one of its bar. */
  override get resolvedPlatform(): GlassPlatform {
    const own = this.platform;
    if (own === 'ios' || own === 'macos') return own;
    return findTabOwner(this)?.resolvedPlatform ?? super.resolvedPlatform;
  }

  /** @internal Called by the tab bar when it is minimised or restored: the accessory moves beside the compact bar or back above the bar. */
  _setInline(inline: boolean): void {
    if (this.hasCustomState('inline') === inline) return;
    this.setCustomState('inline', inline);
    // The first placement is not animated: the accessory is only told where it is.
    if (!this.hasUpdated) return;
    void this.#motion.run('scroll', { opacity: 1, scale: 1 }, { from: { opacity: SETTLE_OPACITY_FROM, scale: SETTLE_SCALE_FROM } });
  }

  /** Removes the accessory with the exit animation: it fades (and scales down, unless Reduce Motion is on) first. */
  async exit(): Promise<void> {
    if (await this.#motion.run('exit', { opacity: 0, scale: SETTLE_SCALE_FROM })) this.remove();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    // Removed from the bar: it is no longer beside a compact bar. A bar it is added to tells it again.
    this.setCustomState('inline', false);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // An accessory added to a bar that has already shown itself enters. Asked at connect, before any update runs: the first
    // accessory (parsed or rendered together with its bar) and server markup do not animate.
    const bar = this.parentElement as (HTMLElement & { hasUpdated?: boolean }) | null;
    this.#enters = bar?.localName === 'glass-tab-bar' && bar.hasUpdated === true;
  }

  protected override firstUpdated(changed: PropertyValues): void {
    super.firstUpdated(changed);
    if (this.#enters) void this.#motion.run('enter', { opacity: 1, scale: 1 }, { from: { opacity: 0, scale: SETTLE_SCALE_FROM } });
    this.#enters = false;
  }

  protected override render(): TemplateResult {
    return html`<glass-surface class="surface" part="surface" radius="capsule"></glass-surface
      ><section class="base" part="base" aria-label=${ifDefined(this.label ? this.label : undefined)}><slot></slot></section>`;
  }
}
