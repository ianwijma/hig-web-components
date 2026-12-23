import type { CSSResultGroup } from 'lit';
import { GlassSheet } from '../sheet/sheet';
import { formSheetStyles } from './form-sheet.styles';

/**
 * A modal form sheet (S20, C4-14): in a compact width it is the bottom sheet of {@link GlassSheet}, in a regular width it is a smaller
 * card in the middle of the window, 540 by 620 (the UIKit form sheet). It is a native `<dialog>` in the top layer (see
 * {@link GlassDialogBase}: `open`, `show()`, `close()`, `requestClose()`, `closedby`, `returnValue`, and the `cancel`, `close`,
 * `beforetoggle` and `toggle` events on the host), with a `glass-surface` as its body. It is `glass-sheet` with one more look.
 *
 * - **Compact width** (the horizontal size class is compact, a window narrower than 640px): exactly `glass-sheet`. It rises from the
 *   bottom edge, rests at a detent, has a grabber, and a drag moves it between detents or down to dismiss it.
 *   `detents`, `detent`, `undimmed-detent` and `grabber` work as on the sheet, and `glass-detent-change` and `glass-detent-settle` fire.
 * - **Regular width**: a card, centred in the window both ways, 540px wide and 620px high, at most the window minus the large-detent
 *   gap (on each side, and above and below). All four corners are round and the shadow is the sheet's. The page behind is dimmed
 *   and cannot be used. There is one implicit detent (the card height): `detents`, `detent`, `undimmed-detent` and `grabber` do not
 *   apply, there is no grabber and no detent event. The look is the full `large-glass` look (`solid` system background by default,
 *   `frosted`, or `same` to keep the glass of `glass-level`). A drag down still pulls the card and dismisses it through the same
 *   `cancel` guard as Esc (`preventDefault()` on `cancel` makes it spring back; `closedby="none"` only stretches it). Enter and exit
 *   slide from and to below the window.
 * - **Resize.** A window that grows or shrinks across 640px while the sheet is open changes it to the other layout without closing it.
 * - **Keyboard and focus.** Esc is a close request through the `cancel` guard in both layouts. Focus goes to the autofocus element,
 *   else the first focusable element of the content, else the dialog; Tab stays inside, the page is inert and does not scroll, and the
 *   focus returns to the opener on close.
 * - **Motion.** Enter and exit slide with a spring without bounce. Reduce Motion: enter and exit fade. `motion="none"` jumps.
 *
 * The sheet has no control size and no title: the content brings its own toolbar. Name the dialog with `aria-label` or `aria-labelledby`.
 *
 * @example
 * // <button commandfor="f" command="--show">Open</button>
 * // <glass-form-sheet id="f" aria-label="New contact" grabber-label="Resize sheet">...</glass-form-sheet>
 *
 * @tagname glass-form-sheet
 *
 * @slot - The content of the sheet. It scrolls inside the sheet.
 *
 * @csspart dialog - The native `<dialog>`. It is the box that moves and changes height.
 * @csspart surface - The `glass-surface` that is the body of the sheet.
 * @csspart content - The scroll container of the content.
 * @csspart grabber - The grabber (compact width only): a `<button>` with more than one detent, a plain decoration with one.
 *
 * @cssstate centred - The sheet is the centred card of a regular width.
 * @cssstate dragging - The user is dragging the sheet.
 * @cssstate detent-medium - The sheet rests at (or goes to) the `medium` detent (compact width).
 * @cssstate detent-large - The sheet rests at (or goes to) the `large` detent (compact width).
 * @cssstate at-largest - The sheet rests at its largest detent (always set for the card).
 * @cssstate non-modal - The sheet is open at or below its `undimmed-detent`: the page behind is usable (compact width).
 * @cssstate closing - The exit motion runs.
 * @cssstate has-grabber - The grabber is shown (visible, or hidden but focused).
 * @cssstate grabber-pressed - The grabber is pressed (pointer or key).
 * @cssstate focus-ring-apple - The Apple focus ring is on (the `focusRing` setting).
 * @cssstate more-contrast - Increase Contrast is on. The grabber uses the secondary label colour.
 *
 * @attr {string} detents - Space separated list of detents (compact width): `medium`, `large`, `N%` of the window height, `Npx`. Default `large`. Not used by the card.
 * @attr {string} detent - The detent the sheet rests at, one of `detents` (compact width). Empty: the smallest.
 * @attr {'auto' | 'visible' | 'hidden'} grabber - `auto` shows the grabber with more than one detent (compact width). Default `auto`.
 * @attr {'any' | 'closerequest' | 'none'} closedby - Who may close the sheet besides the code. The default is `any` (as on the sheet): Esc, and a tap on the dimmed page, ask it to close through the `cancel` guard. `closerequest` leaves the tap out. `none` also stops the drag dismissal.
 * @attr {string} grabber-label - Accessible name of the grabber button (compact width). A development build warns when it is missing.
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Glass method of the body (setting).
 * @attr {string} glass-level - See-through level of the body (setting). Default `regular`.
 * @attr {'solid' | 'frosted' | 'same'} large-glass - The look of the card, and the look that fades in at the largest detent of the bottom sheet. `solid` (default) is the system background, `frosted` the tint and blur of the `frosted` level laid over the glass, `same` keeps the glass as it is.
 * @attr {string} undimmed-detent - See `glass-sheet` (compact width only).
 * @attr {boolean} gestures - `off` turns the pointer drag off (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 * @attr {string} motion-drag - Motion override of the detent change after a drag (setting).
 *
 * Events (inherited from `glass-sheet`, listed there): `glass-detent-change` and `glass-detent-settle` fire in compact width only, as on the sheet. The card has one detent and never fires them.
 *
 * @cssprop [--glass-form-sheet-inline-size] - The width of the card in a regular width, at most the window minus the large-detent gap on each side. Default `--glass-size-form-sheet-inline-size` (540px).
 * @cssprop [--glass-form-sheet-block-size] - The height of the card in a regular width, a length, at most the window minus the large-detent gap above and below. Default `--glass-size-form-sheet-block-size` (620px).
 * @cssprop [--glass-sheet-max-inline-size] - The widest the bottom sheet gets in a wide window (compact width). Default `--glass-size-sheet-max-inline-size` (640px).
 */
export class GlassFormSheet extends GlassSheet {
  static override tagName = 'glass-form-sheet';

  static override styles: CSSResultGroup = [GlassSheet.styles, formSheetStyles];

  /** A card in a regular width, the bottom sheet in a compact one. */
  static override card = true;
}
