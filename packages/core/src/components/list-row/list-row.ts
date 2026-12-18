import { GlassRowBase } from '../../bases/row-base';
import { listRowStyles } from './list-row.styles';

/**
 * One row of a list (C3-03): a title with an optional leading icon or image, a subtitle, a trailing detail or control,
 * and an accessory (a disclosure chevron, a checkmark or a detail button). Put rows in a `glass-list`, directly or
 * inside a `glass-list-section`.
 *
 * Native wrapping (D: Q18) is not possible: a row is a light DOM child of the list, and a custom element cannot be
 * the child of a real `<ul>`, nor can a native `<li>` carry the slots and the shadow tree of a row. The role comes from
 * `ElementInternals`: `listitem` in a plain list, `option` in a selectable one. Layout, parts, states and
 * the properties are documented on {@link GlassRowBase}.
 *
 * @example
 * // <glass-list selection="single" aria-label="Fruit">
 * //   <glass-list-row value="apple" accessory="checkmark">Apple<span slot="subtitle">Red</span></glass-list-row>
 * // </glass-list>
 *
 * @tagname glass-list-row
 */
export class GlassListRow extends GlassRowBase {
  static tagName = 'glass-list-row';

  static override styles = [listRowStyles];
}
