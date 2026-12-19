import type { PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassButtonGroup } from '../button-group/button-group';
import { toolbarGroupStyles } from './toolbar-group.styles';

/**
 * A group of toolbar items in one glass capsule (C5-04, S32), the way Apple groups bar items by function. It is a
 * `glass-button-group` (S06) with a name: the items sit next to each other with no gap, glass buttons in it merge into one
 * capsule through the effect group, and they split back into separate capsules when they leave the group (or the group leaves
 * the bar): the merge and the morph are the effect group's (S01). The role is `group`; `label` (or `aria-label` or
 * `aria-labelledby` on the host, which win) is its accessible name.
 *
 * Put it in a `glass-toolbar`, `glass-bottom-toolbar` or `glass-window-toolbar`. It has no Tab stops of its own there: the
 * toolbar's roving focus covers its items, in order, with the arrow keys. In the overflow menu a group that does not fit becomes
 * one section named by `label`, as a whole. Outside a toolbar it behaves exactly like a button group (Tab moves through every
 * button).
 *
 * @example
 * // <glass-toolbar aria-label="Editor">
 * //   <glass-toolbar-group label="Text style">
 * //     <glass-button variant="glass">Bold</glass-button>
 * //     <glass-button variant="glass">Italic</glass-button>
 * //   </glass-toolbar-group>
 * // </glass-toolbar>
 *
 * @tagname glass-toolbar-group
 *
 * @slot - The items of the group (glass buttons, icon buttons, toggle buttons).
 * @cssstate vertical - The items are laid out in a column.
 *
 * @attr {string} label - The accessible name of the group, also the title of its section in the overflow menu.
 * @attr {'horizontal' | 'vertical'} orientation - The layout direction. Default `horizontal`.
 *
 * @cssprop [--glass-space-button-group] - The gap between the items. 0px on iOS and macOS.
 */
export class GlassToolbarGroup extends GlassButtonGroup {
  static override tagName = 'glass-toolbar-group';
  static override styles = toolbarGroupStyles;

  /** The accessible name of the group. `aria-label` and `aria-labelledby` on the host win. */
  @property({ reflect: true })
  accessor label = '';

  /** A group sits in a bar whose items are centred (on half pixels): its capsule sits on whole device pixels, as the bar's shapes do. */
  protected override get snapShapes(): boolean {
    return true;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.internals.ariaLabel = (this.label ?? '').trim() || null;
  }
}
