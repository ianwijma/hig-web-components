import { GlassListBase } from '../../bases/list-base';
import type { GlassRowBase } from '../../bases/row-base';
import { GlassFormRow } from '../form-row/form-row';
import { GlassListRow } from '../list-row/list-row';
import { GlassListSection } from '../list-section/list-section';
import { listStyles } from './list.styles';

/**
 * A list of rows (C3-01): plain, grouped or inset grouped, optionally selectable (single or multiple). Put
 * `glass-list-row` elements in it, directly or in `glass-list-section` groups, and put the list in a
 * `glass-scroll-view` when it is long: the list itself does not scroll.
 *
 * The list style is the `variant` attribute (D: P16). `automatic` is inset grouped on iOS and plain on macOS, like
 * the SwiftUI automatic list style (S13). Grouped and inset grouped lists look like the grouped boxes of System
 * Settings on macOS. With `selection="single"` or `"multiple"` the list is a listbox, works in a form with `name`,
 * and fires native `input` and `change` when the user selects. Everything the list does is documented on
 * {@link GlassListBase}.
 *
 * Colours are Apple's: secondary text (subtitle, trailing detail, section header and footer) and the white title of a
 * selected macOS row stay below 4.5:1, with a documented exception in the automatic contrast check (S13-i, like S05-j).
 *
 * Native wrapping (D: Q18) is not possible: the rows and sections are light DOM custom elements, so they cannot be
 * the `<li>` children of a real `<ul>`, nor the `<option>` children of a `<select>`. The roles come from
 * `ElementInternals`: `list` or `listbox` on the list, `listitem` or `option` on the rows. A section is a `listitem` that holds a
 * list in a list without selection (ARIA 1.2: a list owns only list items), and a `group` in a selectable list.
 *
 * @example
 * // <glass-scroll-view style="block-size: 20rem">
 * //   <glass-list variant="inset-grouped" selection="single" name="fruit" aria-label="Fruit">
 * //     <glass-list-section><span slot="header">Citrus</span>
 * //       <glass-list-row value="lemon">Lemon</glass-list-row>
 * //     </glass-list-section>
 * //   </glass-list>
 * // </glass-scroll-view>
 *
 * @tagname glass-list
 */
export class GlassList extends GlassListBase {
  static tagName = 'glass-list';

  static override styles = [listStyles];

  /** The rows of the list: list rows, and form rows (S14), which the list marks as last visible and tells their platform. */
  protected override get rowTagName(): string {
    return `${GlassListRow.tagName}, ${GlassFormRow.tagName}`;
  }

  /** A form row is no option: the keyboard and the selection of a selectable list skip it. */
  protected override listboxItems(rows: readonly GlassRowBase[]): HTMLElement[] {
    return super.listboxItems(rows.filter((row) => !(row instanceof GlassFormRow)));
  }

  protected override get sectionTagName(): string {
    return GlassListSection.tagName;
  }
}
