import { html, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassElement } from '../../glass-element';
import { segmentStyles } from './segment.styles';

/**
 * One segment of a segmented control (S24-a): text or an icon (`glass-tabler-icon`). It only works inside a
 * `glass-segmented-control`; the scope bar and the tab view reuse it later. Alone it renders its content and does nothing else.
 *
 * It is a thin element. The control reads its attributes, draws the radio and the thumb around it, and names the radio
 * from the text, or from `label` when the segment holds only an icon. The segment is not focusable and not form-associated.
 * Hide it with the `hidden` attribute: the control leaves it out.
 *
 * @example
 * // <glass-segmented-control aria-label="View">
 * //   <glass-segment value="day">Day</glass-segment>
 * //   <glass-segment value="week" disabled>Week</glass-segment>
 * //   <glass-segment value="grid" label="Grid"><glass-tabler-icon></glass-tabler-icon></glass-segment>
 * // </glass-segmented-control>
 *
 * @tagname glass-segment
 *
 * @slot - The text or the icon of the segment.
 *
 * @attr {string} value - What the control's `value` is while this segment is selected. Without it the segment is known by its index as a string.
 * @attr {boolean} disabled - The segment cannot be selected.
 * @attr {string} label - The accessible name of an icon-only segment. A segment with text is named by its text.
 */
export class GlassSegment extends GlassElement {
  static tagName = 'glass-segment';

  static override styles = [segmentStyles];

  /** What the control's `value` is while this segment is selected. Without it the segment is known by its index as a string. */
  @property({ reflect: true })
  accessor value = '';

  /** The segment cannot be selected. */
  @property({ type: Boolean, reflect: true })
  accessor disabled = false;

  /** The accessible name of an icon-only segment. A segment with text is named by its text. */
  @property({ reflect: true })
  accessor label = '';

  protected override render(): TemplateResult {
    return html`<slot></slot>`;
  }
}
