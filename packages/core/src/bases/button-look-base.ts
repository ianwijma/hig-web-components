import { css, html, nothing, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { devWarn } from '../config/dev';
import { materialTokenStyles } from '../tokens/material.generated';
import { GlassButtonBase, buttonBaseStyles } from './button-base';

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
 * The look of the button components (S06 groundwork): the six variants and four roles as custom properties on the
 * host (`--_role`, `--_fill`, `--_color`), set from the custom states `variant-*` and `role-destructive`; one set of
 * rules draws them. The layers inside the inner button: the glass surface (glass looks) and the fill (`.fill`).
 * Content (label, icon, spinner), size, font and padding belong to the component.
 * A subclass puts it after `buttonBaseStyles`: `static styles = [materialTokenStyles, buttonBaseStyles, buttonLookStyles, ...]`.
 *
 * Filled looks (`bordered-prominent`, `glass-prominent`, role `primary`) use the solid colour tokens, so Increase
 * Contrast never lowers the contrast of the white label (S06-a).
 */
export const buttonLookStyles = css`
  :host {
    --_role: var(--glass-color-accent);
    /* The role colour as a fill under a white label (see S06-a). */
    --_role-solid: var(--glass-color-accent-solid);
    --_radius: var(--glass-radius-control);
    --_fill: transparent;
    --_fill-hover: var(--glass-color-fill-quaternary);
    --_fill-pressed: var(--glass-color-fill-tertiary);
    /* Coloured label text (G24b-s): the text shade of the role, readable on its own background. */
    --_text: var(--glass-color-accent-text);
    --_color: var(--_text);
  }
  :host(:state(role-destructive)) {
    --_role: var(--glass-color-red);
    --_role-solid: var(--glass-color-red-solid);
    --_text: var(--glass-color-red-text);
  }
  /* macOS: small and medium are rounded rectangles, large is a capsule (G24b-g). */
  :host(:state(platform-macos):state(control-size-large)) {
    --_radius: var(--glass-radius-capsule);
  }

  /* bordered: the kit fill, iOS #767680 at 0.12, macOS #000 at 0.08. */
  :host(:state(variant-bordered)) {
    --_fill: var(--glass-color-fill-tertiary);
    --_fill-hover: var(--glass-color-fill-secondary);
    --_fill-pressed: var(--glass-color-fill);
  }
  :host(:state(variant-bordered):state(platform-macos)) {
    --_fill: var(--glass-color-fill-quaternary);
    --_fill-hover: var(--glass-color-fill-tertiary);
    --_fill-pressed: var(--glass-color-fill-secondary);
  }
  /* bordered-tinted: the role colour at 20%. */
  :host(:state(variant-bordered-tinted)) {
    --_fill: color-mix(in srgb, var(--_role) 20%, transparent);
    --_fill-hover: color-mix(in srgb, var(--_role) 28%, transparent);
    --_fill-pressed: color-mix(in srgb, var(--_role) 36%, transparent);
  }
  /* The tint grows on hover and press, so the label moves toward the label colour to stay at 4.5:1 (G24b-s). */
  :host(:state(variant-bordered-tinted):state(hover)) {
    --_color: color-mix(in srgb, var(--_text) 88%, var(--glass-color-label));
  }
  :host(:state(variant-bordered-tinted):state(pressed)) {
    --_color: color-mix(in srgb, var(--_text) 78%, var(--glass-color-label));
  }
  /* bordered-prominent and primary: filled with the solid role colour, a white label (kit, S06-a). */
  :host(:state(variant-bordered-prominent)) {
    --_fill: var(--_role-solid);
    --_fill-hover: color-mix(in srgb, var(--_role-solid) 88%, var(--glass-color-label));
    --_fill-pressed: color-mix(in srgb, var(--_role-solid) 76%, var(--glass-color-label));
    /* glass-allow-value: the label on an accent or red fill is white in both colour schemes (kit); there is no token for it */
    --_color: white;
  }
  /* glass: the label is the primary label colour, the red text shade for destructive. */
  :host(:state(variant-glass)) {
    --_color: var(--glass-color-label);
  }
  :host(:state(variant-glass):state(role-destructive)) {
    --_color: var(--_text);
  }
  /* glass at the clear level: the glass is dimmed (G8b-d), so the label and the red text use the dark-scheme colours in both schemes. */
  :host(:state(variant-glass):state(glass-dimmed)) {
    --glass-color-label: var(--glass-material-clear-label);
    --glass-color-label-secondary: var(--glass-material-clear-label-secondary);
    --glass-color-label-tertiary: var(--glass-material-clear-label-tertiary);
    --glass-color-label-quaternary: var(--glass-material-clear-label-quaternary);
    --glass-color-red-text: var(--glass-material-clear-red-text);
  }
  /* glass-prominent: the solid role colour over the glass, so the rim of the glass still shows. */
  :host(:state(variant-glass-prominent)) {
    --_fill: color-mix(in srgb, var(--_role-solid) 85%, transparent);
    --_fill-hover: color-mix(in srgb, var(--_role-solid) 92%, transparent);
    --_fill-pressed: var(--_role-solid);
    /* glass-allow-value: the label on an accent or red fill is white in both colour schemes (kit); there is no token for it */
    --_color: white;
  }

  [part='base'] {
    border-radius: var(--_radius);
    color: var(--_color);
  }

  .surface,
  .fill {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    pointer-events: none;
  }
  .fill {
    box-sizing: border-box;
    background: var(--_fill);
    transition: background-color var(--glass-motion-fade-duration) var(--glass-motion-fade-easing);
  }
  :host(:state(hover)) .fill {
    background: var(--_fill-hover);
  }
  :host(:state(pressed)) .fill {
    background: var(--_fill-pressed);
  }

  /* Disabled: the label is tertiary, the fill stays. A prominent fill keeps its white label at half opacity. */
  :host(:state(disabled)) [part='base'] {
    color: var(--glass-color-label-tertiary);
  }
  :host(:state(disabled):state(variant-bordered-prominent)) [part='base'],
  :host(:state(disabled):state(variant-glass-prominent)) [part='base'] {
    color: var(--_color);
  }
  :host(:state(disabled):state(variant-bordered-prominent)) :is(.icon, .label),
  :host(:state(disabled):state(variant-glass-prominent)) :is(.icon, .label) {
    opacity: var(--glass-opacity-disabled);
  }

  /* Increase Contrast: a strong border and a bold label. The glass surface draws its own border. */
  :host(:state(more-contrast)) [part='base'] {
    /* glass-allow-value: Increase Contrast wants plain bold; no token has weight 700 for body text */
    font-weight: bold;
  }
  :host(:state(more-contrast)) .fill {
    border: var(--glass-width-stroke) solid var(--glass-color-label);
  }
  :host(:state(more-contrast):state(variant-borderless)) .fill {
    border-color: transparent;
  }
  /* A glass button in a button group (S06): the group draws one outline around the merged shape, so the button keeps no border of its own. The group sets the property on its buttons. */
  :host(:state(more-contrast):state(variant-glass)) .fill,
  :host(:state(more-contrast):state(variant-glass-prominent)) .fill {
    border-color: var(--glass-button-group-border, var(--glass-color-label));
  }

  /* Forced colours: system colours, a border on every look but borderless. */
  @media (forced-colors: active) {
    [part='base'] {
      forced-color-adjust: none;
      color: ButtonText;
    }
    .fill {
      background: ButtonFace;
      border: var(--glass-width-stroke) solid ButtonText;
    }
    :host(:state(variant-borderless)) .fill {
      background: transparent;
      border-color: transparent;
    }
    :host(:state(disabled)) [part='base'],
    :host(:state(disabled)) .fill {
      color: GrayText;
      border-color: GrayText;
    }
    .surface {
      display: none;
    }
  }
`;

/**
 * Base class of the buttons that have the Apple looks (S06 groundwork): `glass-button` and `glass-icon-button`.
 * It adds the look to {@link GlassButtonBase}: the `variant` and `button-role` properties, the custom states the
 * look rules read, the warnings for wrong values and the two look layers (glass surface and fill).
 *
 * Looks (`variant`, G24b-a): `borderless`, `bordered` (default), `bordered-tinted`, `bordered-prominent`, `glass`
 * and `glass-prominent`. The glass looks embed a `glass-surface`, so they follow the `renderer` and `glass-level`
 * settings of the button. Define `GlassSurface` for them and `GlassSpinner` for `loading`.
 *
 * Roles (`button-role`, G24b-b, c, d) change the look only: `primary` is always filled with the accent colour,
 * `destructive` is red, `cancel` looks like `normal`. They add no key handling.
 *
 * @csspart surface - The embedded `glass-surface` of the glass looks.
 * @csspart fill - The layer behind the content that carries the fill and, under Increase Contrast, the border.
 * @cssstate variant-borderless - The drawn look is `borderless`.
 * @cssstate variant-bordered - The drawn look is `bordered`.
 * @cssstate variant-bordered-tinted - The drawn look is `bordered-tinted`.
 * @cssstate variant-bordered-prominent - The drawn look is `bordered-prominent` (also the `primary` role).
 * @cssstate variant-glass - The drawn look is `glass`.
 * @cssstate variant-glass-prominent - The drawn look is `glass-prominent` (also the `primary` role).
 * @cssstate role-destructive - The role is `destructive`.
 *
 * @attr {'borderless' | 'bordered' | 'bordered-tinted' | 'bordered-prominent' | 'glass' | 'glass-prominent'} variant - The look. Default `bordered`.
 * @attr {'normal' | 'primary' | 'destructive' | 'cancel'} button-role - The role, a look only. Default `normal`.
 *
 * @cssprop [--glass-color-accent] - Accent colour of the tinted looks and of the label.
 */
export abstract class GlassButtonLookBase extends GlassButtonBase {
  static override styles: CSSResultGroup = [materialTokenStyles, buttonBaseStyles, buttonLookStyles];

  /** The look: `borderless`, `bordered` (default), `bordered-tinted`, `bordered-prominent`, `glass` or `glass-prominent`. */
  @property({ reflect: true })
  accessor variant: GlassButtonVariant = 'bordered';

  /** The role, a look only: `normal` (default), `primary` (always accent filled), `destructive` (red), `cancel` (like normal). */
  @property({ attribute: 'button-role', reflect: true })
  accessor buttonRole: GlassButtonRole = 'normal';

  /** The look that is drawn: an unknown `variant` is `bordered`, and the `primary` role makes the look prominent. */
  protected get look(): GlassButtonVariant {
    const variant = VARIANTS.includes(this.variant) ? this.variant : 'bordered';
    if (this.#role() !== 'primary') return variant;
    return variant.startsWith('glass') ? 'glass-prominent' : 'bordered-prominent';
  }

  /** True when the drawn look is a glass look. */
  protected get isGlassLook(): boolean {
    return this.look.startsWith('glass');
  }

  /** True when the shape is a capsule: iOS, and large on macOS (G24b-g). Small and medium on macOS are rounded rectangles. */
  protected get isCapsule(): boolean {
    return this.resolvedPlatform === 'ios' || this.resolvedControlSize === 'large';
  }

  #role(): GlassButtonRole {
    return ROLES.includes(this.buttonRole) ? this.buttonRole : 'normal';
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.syncGlassLevelStates();
    if (changed.has('variant') && !VARIANTS.includes(this.variant)) {
      devWarn(`Invalid variant "${this.variant}" on <${this.localName}>. It is drawn as "bordered".`);
    }
    if (changed.has('buttonRole') && !ROLES.includes(this.buttonRole)) {
      devWarn(`Invalid button-role "${this.buttonRole}" on <${this.localName}>. It is drawn as "normal".`);
    }
    const look = this.look;
    for (const name of VARIANTS) this.setCustomState(`variant-${name}`, name === look);
    this.setCustomState('role-destructive', this.#role() === 'destructive');
  }

  /** The two look layers: the glass surface (glass looks only) and the fill. Put them first in the content of {@link renderButton}. */
  protected renderLookLayers(): TemplateResult {
    return html`${this.isGlassLook
      ? html`<glass-surface
          class="surface"
          part="surface"
          radius=${this.isCapsule ? 'capsule' : 'control'}
          ?pressed=${this.isPressed}
          .pressOrigin=${this.pressPoint}
        ></glass-surface>`
      : nothing}<span class="fill" part="fill"></span>`;
  }
}
