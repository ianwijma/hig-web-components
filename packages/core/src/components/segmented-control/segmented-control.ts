import { GlassSegmentedBase } from '../../bases/segmented-base';

/**
 * A segmented control (C2-03): a row of two to seven equal-width segments, one of them selected, like `UISegmentedControl`
 * and `NSSegmentedControl` (APG Radio group). The segments are `glass-segment` children holding text or an icon. A segment
 * that holds only an icon needs a `label` attribute for its accessible name; the control itself needs a name from `aria-label`,
 * `aria-labelledby` or a `<label>`.
 *
 * It wraps one native `<input type="radio">` per segment, so it works in a plain `<form>`: the form data holds the `value` of
 * the selected segment (or its index as a string), `required` and `name` are native, a form reset goes back to the `value`
 * attribute. All four arrow keys move and select (the base handles the keys itself, wraps, and flips them in right-to-left text), a tap selects, and the thumb can
 * be dragged along the inline axis. No segment selected is allowed: no thumb is drawn then. The native `input` and `change`
 * events fire once for each user change. The thumb is solid at rest and becomes a glass lens while pressed or dragged
 * (see {@link GlassSegmentedBase}). Define `GlassSurface` and `GlassSegment` too; `define(GlassSegmentedControl)` does it.
 *
 * @example
 * // <glass-segmented-control aria-label="View" name="view" value="week">
 * //   <glass-segment value="day">Day</glass-segment>
 * //   <glass-segment value="week">Week</glass-segment>
 * //   <glass-segment value="month" disabled>Month</glass-segment>
 * // </glass-segmented-control>
 *
 * @tagname glass-segmented-control
 */
export class GlassSegmentedControl extends GlassSegmentedBase {
  static tagName = 'glass-segmented-control';
}
