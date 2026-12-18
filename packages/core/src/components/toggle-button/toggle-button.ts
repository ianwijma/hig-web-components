import type { CSSResultGroup } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassButton, type GlassButtonVariant } from '../button/button';
import { toggleButtonStyles } from './toggle-button.styles';

/**
 * A button that stays pressed: on or off, like a checkbox in the shape of a button (APG Button, toggle). It has every
 * look, size and glass setting of {@link GlassButton}. It never submits or resets a form.
 *
 * Look (S07-h, S07-i): off never has a tint fill, so on and off always differ. `bordered-tinted` and
 * `bordered-prominent` are `bordered` when off and themselves when on. `glass-prominent` is `glass` when off and
 * `glass-prominent` when on. Any other variant is itself when off and `bordered-tinted` (accent tint, accent label)
 * when on. The `primary` role makes the variant prominent first, as on the button.
 *
 * Model (S07-f), like a native checkbox: the `pressed` attribute is the default state (`defaultPressed`), the
 * `pressed` property is the current state. The property is the default until it is set or the user toggles. A form
 * reset goes back to the default. Setting `pressed` from code fires no event.
 *
 * Form: it is form-associated. With a `name` it sends `value` (default `on`) while it is on and nothing while it is
 * off. A form restore (history, autofill) brings back `on` or `off`. There is no `required`.
 *
 * Events: a user toggle (click, Space, Enter) fires the native `input` (bubbles, composed) and then `change`
 * (bubbles) on the host, once. No custom event. Disabled and loading never toggle.
 *
 * The inner `<button part="base">` has `aria-pressed`. The accessible name is the text in the default slot, or
 * `aria-label` / `aria-labelledby` on the host. Define the same elements as the button:
 * `define(GlassToggleButton, GlassSurface, GlassSpinner)`.
 *
 * @example
 * // <glass-toggle-button name="bold" pressed>Bold</glass-toggle-button>
 *
 * @tagname glass-toggle-button
 *
 * @slot - The label text.
 * @slot icon - A leading icon (for example `glass-tabler-icon`). The spinner replaces it while loading.
 * @csspart surface - The embedded `glass-surface` of the glass looks.
 * @csspart fill - The layer behind the content that carries the fill and, under Increase Contrast, the border.
 * @csspart icon - The wrapper of the icon slot.
 * @csspart label - The wrapper of the label.
 * @csspart spinner - The spinner shown while loading.
 * @cssstate on - The toggle button is on (`pressed`). Not `pressed`, which is the press of a pointer or key.
 *
 * @attr {boolean} pressed - The default state: on. The `pressed` property is the current state.
 * @attr {string} name - Name of the form entry.
 * @attr {string} value - Value sent while on. Default `on`.
 */
export class GlassToggleButton extends GlassButton {
  static override tagName = 'glass-toggle-button';

  static override styles: CSSResultGroup = [GlassButton.styles, toggleButtonStyles];

  protected static override toggleProperty: string | null = 'pressed';

  /** Default state, set by the `pressed` attribute. Used until `pressed` is set or the user toggles, and after a form reset. */
  // The `pressed` attribute is the default and is not written back from `pressed`.
  @property({ attribute: 'pressed', type: Boolean })
  accessor defaultPressed = false;

  /** Current state. The default state until it is set or the user toggles. Setting it fires no event. */
  get pressed(): boolean {
    return this.toggleOn;
  }

  set pressed(next: boolean) {
    this.setToggleOn(next);
  }

  protected override get togglable(): boolean {
    return true;
  }

  protected override get toggleDefault(): boolean {
    return this.defaultPressed;
  }

  /** Off never has a tint fill (S07-i). A tinted look is the on look and off shows its untinted twin. */
  protected override get look(): GlassButtonVariant {
    const look = super.look;
    if (look === 'bordered-tinted' || look === 'bordered-prominent') return this.toggleOn ? look : 'bordered';
    if (look === 'glass-prominent') return this.toggleOn ? look : 'glass';
    return this.toggleOn ? 'bordered-tinted' : look;
  }
}
