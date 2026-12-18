import { css, html } from 'lit';
import { applyCssSettings } from '../../config/css';
import { SETTINGS } from '../../config/settings';
import { getConfig, notifyConfigChange, onConfigChange } from '../../config/store';
import { flatTreeParent } from '../../config/tree';
import { CONTROL_SIZES, GlassElement, TOUCH_QUERY } from '../../glass-element';

/**
 * A configuration area (D: P2). It sets the three-levels settings for everything
 * inside it. A component inside reads the nearest area that has a value, so areas
 * nest like the CSS cascade.
 *
 * Resolution order (D: P1): the component, then the nearest area, then global
 * `configure()`, then the built-in default. The area is found by walking the flat
 * tree (slots and shadow roots), the same path CSS inheritance takes. Changing an
 * attribute, or moving the area, updates the components inside.
 *
 * The metric tokens of the area follow its own `platform` / `control-size`, else the nearest
 * ancestor with the attribute (area or page element), then `configure()`, then the device.
 *
 * Global-only settings (font, text sizing, text scale, transparency, contrast and
 * so on) are not allowed here. They warn in dev builds and are ignored. Set them
 * with `configure()`. The native `lang` and `dir` attributes set locale and direction.
 *
 * Registered only by `define(GlassConfig)`.
 *
 * @example
 * <glass-config renderer="svg" accent="browser" motion="reduced">
 *   <glass-button renderer="webgl">Save</glass-button>
 * </glass-config>
 *
 * @tagname glass-config
 * @slot - Content that uses the area's settings.
 *
 * @attr {'auto' | 'ios' | 'macos'} platform - Size set and shapes.
 * @attr {'small' | 'medium' | 'large'} control-size - Size step.
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Glass method.
 * @attr {string} glass-level - See-through level, one of `GLASS_LEVELS` (`frosted`, `thick`, `regular`, `thin`, `clear`; default `regular`).
 * @attr {'auto' | 'light' | 'dark'} color-scheme - Colour scheme. `auto` follows the browser.
 * @attr {string} accent - `apple-blue`, `browser` or any CSS colour.
 * @attr {'browser' | 'ios'} scrolling - Scroll behaviour of a scroll view.
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level. `auto` follows `prefers-reduced-motion`.
 * @attr {'auto' | 'none' | 'smooth' | 'snappy' | 'bouncy'} motion-enter - Token of the enter animation. `auto` uses the component's motion map. Same for `motion-exit`, `motion-press`, `motion-state`, `motion-drag`, `motion-scroll`, `motion-morph` and `motion-loop`.
 * @attr {'declared' | 'html-in-canvas' | 'none'} webgl-backdrop - Backdrop source of the WebGL renderer.
 * @attr {'browser' | 'apple'} context-menu - Native menu or the Apple long-press menu.
 * @attr {'web-share' | 'apple'} share - OS share sheet or the library sheet.
 * @attr {'auto' | 'apple' | 'pc'} key-style - How `glass-kbd` shows keys: Apple glyphs, PC words, or `auto` (follow the device).
 * @attr {boolean} gestures - Sheet drag, back swipe, swipe actions, pull to refresh. `on` or `off`.
 * @attr {number} long-press-duration - Hold time of a long press in ms (default 500, Apple's `minimumPressDuration`).
 * @attr {number} long-press-movement - How far the pointer may move during a long press in px (default 10, Apple's `allowableMovement`).
 */
export class GlassConfig extends GlassElement {
  static tagName = 'glass-config';

  static override styles = css`
    :host {
      display: contents;
    }
  `;

  protected override settingAttributeChanged(): void {
    notifyConfigChange();
  }

  /** An area does not render again when the config changes. It only refreshes its metric states, which depend on `configure()`. */
  protected override subscribeConfig(): () => void {
    return onConfigChange(() => this.syncMetricStates());
  }

  /**
   * The metric states of an area follow the nearest value in the flat tree, so
   * they match what CSS inheritance gives its light-DOM content: its own
   * attribute, the nearest ancestor with the attribute (area or page element),
   * `configure()`, then the default.
   */
  protected override syncMetricStates(): void {
    const platform = this.#nearest('platform') ?? getConfig().platform ?? 'auto';
    const resolved = platform !== 'auto' ? platform : globalThis.matchMedia?.(TOUCH_QUERY).matches ? 'ios' : 'macos';
    this.setCustomState('platform-ios', resolved === 'ios');
    this.setCustomState('platform-macos', resolved === 'macos');
    const size = this.#nearest('controlSize') ?? getConfig().controlSize ?? 'medium';
    for (const step of CONTROL_SIZES) this.setCustomState(`control-size-${step}`, step === size);
  }

  /** The first valid attribute value on this element or an ancestor in the flat tree. */
  #nearest<K extends 'platform' | 'controlSize'>(name: K): ReturnType<(typeof SETTINGS)[K]['parse']> | undefined {
    const { attribute, parse } = SETTINGS[name];
    for (let node: Node | null = this; node; node = flatTreeParent(node)) {
      if (node.nodeType !== 1) continue;
      const raw = (node as Element).getAttribute(attribute);
      const value = raw === null ? undefined : parse(raw);
      if (value !== undefined) return value as ReturnType<(typeof SETTINGS)[K]['parse']>;
    }
    return undefined;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // An area defined late is upgraded with its attributes already set: write its CSS settings too.
    applyCssSettings(this);
    notifyConfigChange();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    notifyConfigChange();
  }

  protected override render() {
    return html`<slot></slot>`;
  }
}
