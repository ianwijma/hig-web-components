import { GlassTableBase } from '../../bases/table-base';
import type { MotionMap } from '../../motion/motion-map';
import { tableStyles } from './table.styles';

/**
 * A sortable, resizable table of rows and columns (C3-06). Set `columns` and `rows` (plain data) and the table renders a native
 * `<table>`. Put the table in a `glass-scroll-view` when it is long: the table itself does not scroll. Everything the table does is
 * documented on {@link GlassTableBase}.
 *
 * - **Sorting.** A column with `sortable: true` has a button in its header (click, Enter or Space). The header gets `aria-sort` and a
 *   chevron, a live region announces the sort, and the table fires `glass-sort` first. Unless a listener cancels it, the table sorts its
 *   rows itself; cancel it to sort on your side (a server, a big data set) and set `rows`. By P6 no native event fits (`change` is the
 *   selection), so this is the one custom event; the decision is in `custom-events.json` and the manifest.
 * - **Resizing.** Every column has a handle at its inline end (`resizable: false` takes it away): a drag, or Left and Right on the focused
 *   handle (Shift for larger steps, Home and End for the smallest and largest width). No event is fired, and `columns` is never changed.
 * - **Touch.** On a coarse pointer the header is as high as the hit target (44). The touch target of a resize handle is 44 wide and
 *   centred on the column border, half in the next header cell (the last column has no next cell: its handle stays inside, and its
 *   label ends before it); the rest of a header cell is the sort button. With a handle on each side, a middle column of 44 or less and
 *   a last column of 66 or less have no touch target for sorting (keys and a screen reader still sort): widen the column. The first
 *   column keeps a strip at every width.
 * - **Selection.** `selection="single"` or `"multiple"` makes the table a `grid` with a roving focus; a user change fires native `input`
 *   and `change`, like `glass-list`.
 * - **Form.** With a `name` a selectable table sends one entry per selected row (its id), supports `required`, reset and restore.
 *
 * The native element is a `<table>` in the shadow root (D: Q18). Both platforms draw the macOS table (a table is a macOS pattern); on
 * iOS the rows are as tall as a list row.
 *
 * @example
 * // const table = document.querySelector('glass-table');
 * // table.columns = [{ key: 'name', label: 'Name', sortable: true }, { key: 'size', label: 'Size', sortable: true, align: 'end' }];
 * // table.rows = [{ id: 'a', cells: { name: 'Readme', size: 12 } }, { id: 'b', cells: { name: 'Notes', size: 4 } }];
 * // <glass-scroll-view style="block-size: 20rem"><glass-table label="Files" selection="single" name="file"></glass-table></glass-scroll-view>
 *
 * @tagname glass-table
 *
 * @fires glass-sort - The user asked to sort by a column (click, Enter or Space on its header button). No native event fits: `change` is the selection (P6, P17). Cancelable: `preventDefault()` keeps the rows as they are and leaves the sorting to the app. `detail` is `{ key, direction }`.
 * @fires input - The user changed the selection. Native event, composed. Not fired when code sets the selection.
 * @fires change - The user committed a change of the selection. Native event. Not fired when code sets the selection.
 */
export class GlassTable extends GlassTableBase {
  static tagName = 'glass-table';

  static override styles = tableStyles;

  /** The sort indicator and the selection fill fade (`state`); nothing in a table moves. */
  static motion: MotionMap = { state: { token: 'spring.snappy' } };
}
