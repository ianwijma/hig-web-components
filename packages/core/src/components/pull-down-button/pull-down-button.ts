import type { CSSResultGroup } from 'lit';
import { GlassMenuButtonBase } from '../../bases/menu-button-base';
import { tablerChevronDown } from '../../icons/tabler.generated';
import type { TablerIconData } from '../../icons/types';
import { pullDownButtonStyles } from './pull-down-button.styles';

/**
 * A pull-down button (C4-05): a button that shows a menu of actions. It is a {@link GlassMenuButtonBase}: the inner native
 * `<button>`, the looks (`variant`, `button-role`), `disabled`, `loading`, press, hover and focus ring work as on `glass-button`,
 * and the menu wiring, the open state and the keyboard are the base's. It is an action button, not a form control: it has no value
 * and never submits (the inner button is always `type="button"`).
 *
 * The menu is a `glass-menu` child with `slot="menu"`, and everything in the default slot is the label. Define the button with
 * `define(GlassPullDownButton)`: it registers the menu, its items and the parts first (G26-e).
 *
 * ```html
 * <glass-pull-down-button>
 *   Sort
 *   <glass-menu slot="menu" label="Sort by">
 *     <glass-menu-item>Name</glass-menu-item>
 *     <glass-menu-item>Date</glass-menu-item>
 *   </glass-menu>
 * </glass-pull-down-button>
 * ```
 *
 * A labelled button ends with a chevron-down (S19-11). An icon-only button (an icon in the `icon` slot and no label text) draws no
 * indicator and is named by `label`. Give the menu a `label` too: without one the invoker names it, and that is the whole host.
 * The default look is per platform when no `variant` is set (S19-10): `bordered` on macOS, `borderless` (plain accent text) on iOS.
 *
 * Keys (APG Menu button): Enter, Space and ArrowDown open the menu with focus on the first item, ArrowUp opens it on the last
 * item. Esc and choosing an item return focus to the button. A click while the menu is open closes it. While the menu is open the
 * button keeps its pressed highlight and has the custom state `open`. The menu is anchored to the button and opens below it.
 *
 * Events: native only. `click` on the button, `beforetoggle` and `toggle` on the menu (`event.source` is the button), `click` and
 * `command` on the items. The button has no event of its own.
 *
 * Motion map (inherited): `press` and `state` from the base. The menu has its own `enter` and `exit`. The `morph` of the menu from
 * its button is not built yet (S19-3): the menu uses its enter and exit motion.
 *
 * Not built (S19-12): a primary action on tap with the menu on long press.
 *
 * @example
 * // <glass-pull-down-button>Actions<glass-menu slot="menu" label="Actions"><glass-menu-item>Copy</glass-menu-item></glass-menu></glass-pull-down-button>
 *
 * @tagname glass-pull-down-button
 *
 * @slot - The label. Leave it empty for an icon-only button.
 * @slot icon - A leading icon (for example `glass-tabler-icon`). The spinner replaces it while loading.
 * @slot menu - The one `glass-menu` this button opens.
 * @csspart surface - The embedded `glass-surface` of the glass looks.
 * @csspart fill - The layer behind the content that carries the fill and, under Increase Contrast, the border.
 * @csspart icon - The wrapper of the icon slot.
 * @csspart label - The wrapper of the label.
 * @csspart indicator - The chevron-down after the label (not drawn when icon-only).
 * @csspart spinner - The spinner shown while loading.
 * @cssstate open - The menu is open.
 * @cssstate icon-only - There is no label text, only an icon.
 * @cssstate platform-ios - The resolved platform is iOS.
 * @cssstate platform-macos - The resolved platform is macOS.
 * @cssstate control-size-small - The resolved control size is small.
 * @cssstate control-size-medium - The resolved control size is medium.
 * @cssstate control-size-large - The resolved control size is large.
 *
 * @attr {'borderless' | 'bordered' | 'bordered-tinted' | 'bordered-prominent' | 'glass' | 'glass-prominent'} variant - The look. Default `bordered` on macOS, `borderless` on iOS.
 * @attr {'normal' | 'primary' | 'destructive' | 'cancel'} button-role - The role, a look only. Default `normal`.
 * @attr {'small' | 'medium' | 'large'} control-size - Size of the button (setting).
 * @attr {'ios' | 'macos' | 'auto'} platform - Platform look (setting).
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Renderer of the glass looks (setting).
 * @attr {string} glass-level - Glass level of the glass looks (setting).
 * @attr {string} accent - Accent colour (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 * @attr {string} motion-press - Motion override of the press animation (setting).
 */
export class GlassPullDownButton extends GlassMenuButtonBase {
  static tagName = 'glass-pull-down-button';

  /** @internal The elements the template uses, and the menu. `define(GlassPullDownButton)` registers them first (G26-e). */
  static override dependencies = [...GlassMenuButtonBase.dependencies];

  static override styles: CSSResultGroup = [GlassMenuButtonBase.styles, pullDownButtonStyles];

  /** Open question S19-11: the pull-down indicator is a chevron-down after the label, none when icon-only. */
  protected override get indicatorIcon(): TablerIconData {
    return tablerChevronDown;
  }
}
