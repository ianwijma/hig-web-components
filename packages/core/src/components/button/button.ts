import { html, nothing, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassButtonBase, buttonBaseStyles } from '../../bases/button-base';
import { devWarn } from '../../config/dev';
import { materialTokenStyles } from '../../tokens/material.generated';
import { GlassSpinner } from '../spinner/spinner';
import { GlassSurface } from '../surface/surface';
import { buttonStyles } from './button.styles';

/** The looks of a button, with the names of Apple's kit (G24b-a). */
export type GlassButtonVariant =
  | 'borderless'
  | 'bordered'
  | 'bordered-tinted'
  | 'bordered-prominent'
  | 'glass'
  | 'glass-prominent';

/** The role of a button. A role is a look only (G24b-d). */
export type GlassButtonRole = 'normal' | 'primary' | 'destructive' | 'cancel';

const VARIANTS: readonly GlassButtonVariant[] = [
  'borderless',
  'bordered',
  'bordered-tinted',
  'bordered-prominent',
  'glass',
  'glass-prominent',
];
const ROLES: readonly GlassButtonRole[] = ['normal', 'primary', 'destructive', 'cancel'];

/**
 * A push button in the Apple look. It works in a plain `<form>`: `type="submit"` (default) submits, `type="reset"`
 * resets, `type="button"` does nothing (see {@link GlassButtonBase}).
 *
 * Looks (`variant`, G24b-a): `borderless`, `bordered` (default), `bordered-tinted`, `bordered-prominent`, `glass`
 * and `glass-prominent`. The glass looks embed a `glass-surface`, so they follow the `renderer` and `glass-level`
 * settings of the button. Define `GlassSurface` for them, `GlassSpinner` for `loading`, and an icon element for
 * the `icon` slot: `define(GlassButton, GlassSurface, GlassSpinner)`.
 *
 * Roles (`button-role`, G24b-b, c, d) change the look only: `primary` is always filled with the accent colour,
 * `destructive` is red, `cancel` looks like `normal`. They add no key handling: Return does not press a primary
 * button and Escape does not press a cancel button.
 *
 * Loading (G24b-e, f): the spinner takes the place of the leading icon and the label stays. The button keeps focus
 * and is `aria-busy`; a click does nothing and does not submit.
 *
 * The accessible name is the text in the default slot, or `aria-label` / `aria-labelledby` on the host.
 *
 * @example
 * // <glass-button variant="bordered-prominent">Save</glass-button>
 * // <glass-button variant="glass" type="button"><glass-tabler-icon slot="icon"></glass-tabler-icon>Share</glass-button>
 *
 * @tagname glass-button
 *
 * @slot - The label text.
 * @slot icon - A leading icon (for example `glass-tabler-icon`). The spinner replaces it while loading. In right-to-left text it sits on the right.
 * @csspart surface - The embedded `glass-surface` of the glass looks.
 * @csspart fill - The layer behind the content that carries the fill and, under Increase Contrast, the border.
 * @csspart icon - The wrapper of the icon slot.
 * @csspart label - The wrapper of the label.
 * @csspart spinner - The spinner shown while loading.
 * @cssstate platform-ios - The resolved platform is iOS.
 * @cssstate platform-macos - The resolved platform is macOS.
 * @cssstate control-size-small - The resolved control size is small.
 * @cssstate control-size-medium - The resolved control size is medium.
 * @cssstate control-size-large - The resolved control size is large.
 *
 * @attr {'borderless' | 'bordered' | 'bordered-tinted' | 'bordered-prominent' | 'glass' | 'glass-prominent'} variant - The look. Default `bordered`.
 * @attr {'normal' | 'primary' | 'destructive' | 'cancel'} button-role - The role, a look only. Default `normal`.
 * @attr {'small' | 'medium' | 'large'} control-size - Size of the button (setting).
 * @attr {'ios' | 'macos' | 'auto'} platform - Platform look (setting).
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Renderer of the glass looks (setting).
 * @attr {string} glass-level - Glass level of the glass looks (setting).
 * @attr {string} accent - Accent colour (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 * @attr {string} motion-press - Motion override of the press animation (setting).
 *
 * @cssprop [--glass-color-accent] - Accent colour of the prominent and tinted looks and of the label.
 */
export class GlassButton extends GlassButtonBase {
  static tagName = 'glass-button';

  /** @internal The elements the template uses. `define(GlassButton)` registers them first (G26-e). */
  static dependencies = [GlassSurface, GlassSpinner];

  static override styles: CSSResultGroup = [materialTokenStyles, buttonBaseStyles, buttonStyles];

  /** The look: `borderless`, `bordered` (default), `bordered-tinted`, `bordered-prominent`, `glass` or `glass-prominent`. */
  @property({ reflect: true })
  accessor variant: GlassButtonVariant = 'bordered';

  /** The role, a look only: `normal` (default), `primary` (always accent filled), `destructive` (red), `cancel` (like normal). */
  @property({ attribute: 'button-role', reflect: true })
  accessor buttonRole: GlassButtonRole = 'normal';

  #hasIcon = false;

  /** The look that is drawn: an unknown `variant` is `bordered`, and the `primary` role makes the look prominent. */
  #look(): GlassButtonVariant {
    const variant = VARIANTS.includes(this.variant) ? this.variant : 'bordered';
    if (this.#role() !== 'primary') return variant;
    return variant.startsWith('glass') ? 'glass-prominent' : 'bordered-prominent';
  }

  #role(): GlassButtonRole {
    return ROLES.includes(this.buttonRole) ? this.buttonRole : 'normal';
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.syncGlassLevelStates();
    if (changed.has('variant') && !VARIANTS.includes(this.variant)) {
      devWarn(`Invalid variant "${this.variant}" on <glass-button>. It is drawn as "bordered".`);
    }
    if (changed.has('buttonRole') && !ROLES.includes(this.buttonRole)) {
      devWarn(`Invalid button-role "${this.buttonRole}" on <glass-button>. It is drawn as "normal".`);
    }
    const look = this.#look();
    for (const name of VARIANTS) this.setCustomState(`variant-${name}`, name === look);
    this.setCustomState('role-destructive', this.#role() === 'destructive');
  }

  protected override render(): TemplateResult {
    const glass = this.#look().startsWith('glass');
    // iOS: capsule. macOS: rounded rectangle for small and medium, capsule for large (G24b-g).
    const capsule = this.resolvedPlatform === 'ios' || this.resolvedControlSize === 'large';
    return this.renderButton(html`
      ${glass
        ? html`<glass-surface
            class="surface"
            part="surface"
            radius=${capsule ? 'capsule' : 'control'}
            ?pressed=${this.isPressed}
            .pressOrigin=${this.pressPoint}
          ></glass-surface>`
        : nothing}
      <span class="fill" part="fill"></span>
      <span class="icon" part="icon" ?hidden=${this.loading || !this.#hasIcon}
        ><slot name="icon" @slotchange=${this.#onIconSlot}></slot
      ></span>
      ${this.loading ? html`<glass-spinner class="spinner" part="spinner" aria-hidden="true"></glass-spinner>` : nothing}
      <span class="label" part="label"><slot></slot></span>
    `);
  }

  readonly #onIconSlot = (event: Event): void => {
    const has = (event.target as HTMLSlotElement).assignedNodes().length > 0;
    if (has === this.#hasIcon) return;
    this.#hasIcon = has;
    this.requestUpdate();
  };
}
