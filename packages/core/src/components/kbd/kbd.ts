import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassPreferencesController } from '../../a11y/preferences';
import { resolveSetting } from '../../config/resolve';
import { GlassElement } from '../../glass-element';
import { isApplePlatform } from '../../interaction/key-map';
import { parseKeys, spokenKeys } from '../../interaction/keys';
import type { GlassTextStyleName } from '../../tokens/metrics';
import { kbdStyles } from './kbd.styles';

/** Look of `glass-kbd`: plain glyphs, or one small keycap per key. */
export type GlassKbdVariant = 'plain' | 'keycap';

/**
 * A keyboard shortcut such as `mod+shift+k`: glyphs on Apple devices (⇧⌘K), words elsewhere (Ctrl+Shift+K). The
 * `key-style` setting forces one. The order is fixed whatever the input order: ⌃ ⌥ ⇧ ⌘ then the key on Apple, Ctrl+Alt+Shift+Win+key
 * elsewhere. Without `keys` the slotted text is shown as it is.
 *
 * The glyphs are hidden from assistive technology. A visually hidden text with the key names says the shortcut
 * once (`Shift Command K`). The English names can be replaced with the global `keyNames` setting. The shortcut
 * reads left to right and is isolated in right-to-left text.
 *
 * Plain inherits colour and font from its context. The `keycap` variant draws one small box per key.
 *
 * @example
 * // <glass-kbd keys="mod+shift+k"></glass-kbd>
 *
 * @tagname glass-kbd
 *
 * @slot - Free text, shown when `keys` is absent.
 * @csspart base - The outer `kbd` that holds the shortcut.
 * @csspart key - One key (`kbd`), or the slotted text when `keys` is absent.
 * @cssstate apple-keys - The keys show as Apple glyphs (the resolved `key-style` is `apple`).
 * @cssstate keycap - The `keycap` variant is set.
 * @cssstate more-contrast - Increase Contrast is on (media query or the `contrast` setting). A keycap has a stronger border.
 * @cssstate platform-ios - The resolved platform is iOS. With a `text-style` the tokens are the iOS ones.
 * @cssstate platform-macos - The resolved platform is macOS. With a `text-style` the tokens are the macOS ones.
 *
 * @attr {'auto' | 'apple' | 'pc'} key-style - How the keys show (setting): Apple glyphs, PC words, or `auto` (follow the device).
 */
export class GlassKbd extends GlassElement {
  static tagName = 'glass-kbd';

  static override styles = [kbdStyles];

  readonly #preferences = new GlassPreferencesController(this);

  /** The shortcut, such as `mod+shift+k`. Absent: the slotted text is shown. */
  @property({ reflect: true })
  accessor keys: string | undefined;

  /** Look: `plain` glyphs, or one `keycap` per key. */
  @property({ reflect: true })
  accessor variant: GlassKbdVariant = 'plain';

  /** Text style that sets size, line height, weight and tracking. Absent: the font is inherited. */
  @property({ attribute: 'text-style', reflect: true })
  accessor textStyle: GlassTextStyleName | undefined;

  /** True when the keys show as Apple glyphs: the resolved `keyStyle` is `apple`, or `auto` on an Apple device. */
  get #apple(): boolean {
    const style = resolveSetting(this, 'keyStyle');
    return style === 'auto' ? isApplePlatform() : style === 'apple';
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('apple-keys', this.#apple);
    this.setCustomState('keycap', this.variant === 'keycap');
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
  }

  protected override render(): TemplateResult {
    if (!this.keys?.trim()) {
      return html`<kbd class="base" part="base"><kbd class="key" part="key"><slot></slot></kbd></kbd>`;
    }
    const apple = this.#apple;
    const parts = parseKeys(this.keys, { apple, names: resolveSetting(this, 'keyNames') });
    return html`<kbd class="base" part="base"
      ><span class="run" aria-hidden="true"
        >${parts.map(
          (part, index) =>
            html`${index > 0 && !apple ? html`<span class="sep">+</span>` : nothing}<kbd class="key" part="key">${part.label}</kbd>`,
        )}</span
      ><span class="spoken">${spokenKeys(parts)}</span></kbd
    >`;
  }
}
