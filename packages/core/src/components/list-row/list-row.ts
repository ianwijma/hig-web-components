import { property } from 'lit/decorators.js';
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
 * Swipe actions (S14): a `glass-swipe-actions` element in the `swipe-actions` slot sits behind the row (the styles of the row
 * place it over the whole box). The element moves the row sideways and reveals its actions. While the slot is filled the row
 * has the custom state `swipe-actions` and an opaque background, so the actions never show through. Only the list row has
 * this slot: the other rows built on the Row base (the form row, the sidebar item) do not.
 *
 * @example
 * // <glass-list selection="single" aria-label="Fruit">
 * //   <glass-list-row value="apple" accessory="checkmark">Apple<span slot="subtitle">Red</span></glass-list-row>
 * // </glass-list>
 *
 * @tagname glass-list-row
 *
 * @slot swipe-actions - A `glass-swipe-actions` element: the actions that a swipe of the row reveals. It sits behind the row.
 *
 * @cssstate swipe-actions - The `swipe-actions` slot has an element: the row is opaque and can be moved sideways.
 */
export class GlassListRow extends GlassRowBase {
  static tagName = 'glass-list-row';

  static override styles = [listRowStyles];

  /** Words that a `glass-command-palette` also finds the row by. They are not shown. A list does not use them. */
  @property({ reflect: true, useDefault: true })
  accessor keywords = '';

  /** @internal The list row renders the `swipe-actions` slot. */
  override get _supportsSwipeActions(): boolean {
    return true;
  }
}
