import type { CSSResultGroup, PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { devWarn } from '../../config/dev';
import { GlassEffectGroup } from '../effect-group/effect-group';
import { buttonGroupStyles } from './button-group.styles';

/** The direction the buttons of a group are laid out in (S06). */
export type GlassButtonGroupOrientation = 'horizontal' | 'vertical';

/**
 * Groups buttons into one shape (C1-04, S06), the way Apple puts toolbar items in one capsule. It is a
 * `glass-effect-group` (S01) with a layout: an inline flex row (or column) with no gap (`--glass-space-button-group`, 0px),
 * the role `group` and the name from `aria-label` or `aria-labelledby`. The buttons stay in its light DOM, so each keeps its
 * own focus, events, form and ARIA.
 *
 * Buttons with a glass look (`variant="glass"` or `"glass-prominent"`) merge into one glass shape. Pressing one scales that
 * button and the shape follows it. Buttons with any other look (`bordered`, `borderless`, ...) sit side by side with no
 * gap but draw their own shapes and do not merge: the group only lays them out.
 *
 * Tab moves through every button in turn. The group has no roving focus and no arrow keys: that is the toolbar (S32).
 * `spacing` and every other part of the effect group work as there.
 *
 * @example
 * // <glass-button-group aria-label="Text style">
 * //   <glass-button variant="glass">Bold</glass-button>
 * //   <glass-button variant="glass">Italic</glass-button>
 * // </glass-button-group>
 *
 * @tagname glass-button-group
 *
 * @slot - The buttons.
 * @cssstate vertical - The buttons are laid out in a column.
 *
 * @attr {'horizontal' | 'vertical'} orientation - The layout direction. Default `horizontal`.
 *
 * @cssprop [--glass-space-button-group] - The gap between the buttons. 0px on iOS and macOS.
 */
export class GlassButtonGroup extends GlassEffectGroup {
  static override tagName = 'glass-button-group';

  static override styles: CSSResultGroup = buttonGroupStyles;

  /** `horizontal` lays the buttons out in a row in the writing direction (mirrored in RTL), `vertical` in a column. */
  @property({ reflect: true })
  accessor orientation: GlassButtonGroupOrientation = 'horizontal';

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (changed.has('orientation') && this.orientation !== 'horizontal' && this.orientation !== 'vertical') {
      devWarn(`Invalid orientation "${this.orientation}" on <${this.localName}>. It is laid out as "horizontal".`);
    }
    this.setCustomState('vertical', this.orientation === 'vertical');
    // A group of its own: the name comes from the host's `aria-label` or `aria-labelledby`. The app's own `role` attribute wins over this.
    this.internals.role = 'group';
  }
}
