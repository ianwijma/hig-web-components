import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { devWarn } from '../../config/dev';
import { resolveSetting } from '../../config/resolve';
import type { GlassLevel } from '../../config/settings';
import { GlassElement } from '../../glass-element';
import { PressController } from '../../interaction/press';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import type { GlassElementClass } from '../../define';
import { GlassSurface } from '../surface/surface';
import { appIconStyles } from './app-icon.styles';

/** The icon sizes, a look only (S46-f). */
export const APP_ICON_SIZES = ['small', 'medium', 'large'] as const;

/** An app icon size. */
export type GlassAppIconSize = (typeof APP_ICON_SIZES)[number];

/** The icon appearances, named after the iOS 26 Home Screen appearances (S46-e). */
export const APP_ICON_APPEARANCES = ['auto', 'default', 'dark', 'clear', 'tinted'] as const;

/** An app icon appearance. */
export type GlassAppIconAppearance = (typeof APP_ICON_APPEARANCES)[number];

/** The appearance in use: `auto` is resolved by the colour scheme. */
export type GlassAppIconShownAppearance = Exclude<GlassAppIconAppearance, 'auto'>;

/** Elements that make the icon a trigger: it then presses. A `role` or a `tabindex` on the icon itself does the same. */
const TRIGGER_SELECTOR = 'a[href], button, [role="button"], [role="link"], [role="menuitem"], summary';

/**
 * An app icon tile (C7-13): the rounded icon of the Home Screen with an optional label under it, in the iOS 26
 * appearances default, dark, clear and tinted. It wraps a native `<img part="image">` and shows it on a rounded tile. It is
 * a look only: no event, not focusable by itself (put it in a link or a button, or give it `role` and `tabindex`, and
 * `glass-quick-actions` can use it as its trigger).
 *
 * Images: `src` is the default image, `dark-src` the dark one (else `src`), `tinted-src` the grayscale layer that the clear and
 * tinted looks use (else `src`, desaturated). `alt` goes to the image. With a visible `label` the image alt is empty, so the
 * name is not read twice. Without `alt` and without `label` the image is decorative.
 *
 * `appearance`: `auto` (default) is `default` in the light and `dark` in the dark colour scheme (the `color-scheme`
 * setting, else the browser). `dark` puts the dark image on a dark tile. `clear` shows the grayscale image over clear glass
 * (the glass level of the settings, `clear` by default). `tinted` shows the grayscale image tinted with the accent colour
 * over dark glass. Under forced colours the glass and the tint are dropped.
 *
 * `size` (look only): `small` 40, `medium` 60 (default, 64 on macOS) and `large` 76 (PROVISIONAL, see S46-f). The corner
 * radius is 22.37 percent of the side, with `corner-shape: squircle` where the browser has it.
 *
 * While the icon is a trigger (inside a link or button, or with `role` or `tabindex`) it scales to 0.96 while it is
 * pressed with a pointer (`press`, `spring.snappy`). When the shown image changes (a new `src`, a colour scheme change) it
 * fades in (`state`).
 *
 * @example
 * // <glass-app-icon src="/icons/notes.png" dark-src="/icons/notes-dark.png" label="Notes"></glass-app-icon>
 * // <a href="/notes"><glass-app-icon src="/icons/notes.png" alt="Notes" appearance="tinted"></glass-app-icon></a>
 *
 * @tagname glass-app-icon
 *
 * @csspart base - The wrapper of the tile and the label.
 * @csspart tile - The rounded tile. The press animation scales it.
 * @csspart surface - The glass of the `clear` and `tinted` looks.
 * @csspart image - The native `<img>`.
 * @csspart tint - The accent tint of the `tinted` look.
 * @csspart label - The label under the tile. One line with an ellipsis. Not rendered without `label`.
 * @cssstate appearance-default - The shown appearance is `default`.
 * @cssstate appearance-dark - The shown appearance is `dark`.
 * @cssstate appearance-clear - The shown appearance is `clear`.
 * @cssstate appearance-tinted - The shown appearance is `tinted`.
 * @cssstate pressed - The icon is pressed with a pointer while it is a trigger.
 *
 * @cssprop {<length>} [--glass-app-icon-size] - Side of the tile. Default: the size of `size`.
 *
 * @attr {string} src - The default image.
 * @attr {string} dark-src - The image of the dark appearance. Default: `src`.
 * @attr {string} tinted-src - The grayscale layer of the clear and tinted appearances. Default: `src`, desaturated.
 * @attr {string} alt - The text alternative of the image. Empty (decorative) when `label` is set.
 * @attr {string} label - The text under the icon.
 * @attr {'small' | 'medium' | 'large'} [size=medium] - The size of the tile (look only).
 * @attr {'auto' | 'default' | 'dark' | 'clear' | 'tinted'} [appearance=auto] - The look of the icon.
 * @attr {string} glass-level - See-through level of the clear and tinted looks (setting). Default `clear`.
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Glass method (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 */
export class GlassAppIcon extends GlassElement {
  static tagName = 'glass-app-icon';

  static override styles = appIconStyles;

  static dependencies: readonly GlassElementClass[] = [GlassSurface];

  /** The clear and tinted looks sit on clear glass unless the settings say another level (S46-g). */
  static defaultGlassLevel: GlassLevel = 'clear';

  /** `press` scales the tile while the icon is a trigger; `state` fades in a changed image. */
  static motion: MotionMap = {
    press: { token: 'spring.snappy', interruptible: true },
    state: { token: 'fade' },
  };

  readonly #motion = new MotionController(this);
  #schemeQuery: MediaQueryList | undefined;
  #radius: number | undefined;
  #shown: string | undefined;

  constructor() {
    super();
    // The controller adds itself to the host. No keys: the icon is not focusable, so only a pointer presses it.
    new PressController(this, {
      onChange: (pressed) => this.setCustomState('pressed', pressed),
      disabled: () => !this.#isTrigger(),
      keys: [],
      swallowClick: false,
      motion: this.#motion,
      motionTarget: () => this.renderRoot?.querySelector<HTMLElement>('[part="tile"]') ?? null,
    });
  }

  /** The default image. */
  @property()
  accessor src: string | undefined;

  /** The image of the dark appearance. */
  @property({ attribute: 'dark-src' })
  accessor darkSrc: string | undefined;

  /** The grayscale layer image of the clear and tinted appearances. */
  @property({ attribute: 'tinted-src' })
  accessor tintedSrc: string | undefined;

  /** The text alternative of the image. Empty when `label` is shown. */
  @property()
  accessor alt: string | undefined;

  /** The text under the icon. */
  @property()
  accessor label: string | undefined;

  /** The size of the tile, a look only. An unknown value warns and draws `medium`. */
  @property({ reflect: true })
  accessor size: GlassAppIconSize = 'medium';

  /** The look of the icon. An unknown value warns and uses `auto`. */
  @property({ reflect: true })
  accessor appearance: GlassAppIconAppearance = 'auto';

  /** The appearance in use: `appearance` with `auto` resolved by the colour scheme. */
  get shownAppearance(): GlassAppIconShownAppearance {
    const wanted = (APP_ICON_APPEARANCES as readonly string[]).includes(this.appearance) ? this.appearance : 'auto';
    if (wanted !== 'auto') return wanted as GlassAppIconShownAppearance;
    const scheme = resolveSetting(this, 'colorScheme');
    const dark = scheme === 'auto' ? (this.#schemeQuery?.matches ?? globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false) : scheme === 'dark';
    return dark ? 'dark' : 'default';
  }

  /** The image that is shown: the one of the appearance, with the fallbacks `dark-src` to `src` and `tinted-src` to `src`. */
  get shownSrc(): string | undefined {
    switch (this.shownAppearance) {
      case 'dark':
        return this.darkSrc || this.src;
      case 'clear':
      case 'tinted':
        return this.tintedSrc || this.src;
      default:
        return this.src;
    }
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#schemeQuery = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
    this.#schemeQuery?.addEventListener('change', this.#onSchemeChange);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#schemeQuery?.removeEventListener('change', this.#onSchemeChange);
    this.#schemeQuery = undefined;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    // A removed attribute sets the property to `null`: that is the default, not a wrong value.
    if (changed.has('size') && this.size && !(APP_ICON_SIZES as readonly string[]).includes(this.size)) {
      devWarn(`<glass-app-icon> size "${this.size}" is not one of ${APP_ICON_SIZES.join(', ')}. medium is used.`);
    }
    if (changed.has('appearance') && this.appearance && !(APP_ICON_APPEARANCES as readonly string[]).includes(this.appearance)) {
      devWarn(`<glass-app-icon> appearance "${this.appearance}" is not one of ${APP_ICON_APPEARANCES.join(', ')}. auto is used.`);
    }
    const shown = this.shownAppearance;
    for (const name of ['default', 'dark', 'clear', 'tinted'] as const) this.setCustomState(`appearance-${name}`, name === shown);
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    // The glass needs the radius of the tile in px (the `svg` and `webgl` renderers). The tile has the radius from CSS.
    const tile = this.renderRoot.querySelector<HTMLElement>('[part="tile"]');
    if (tile) {
      const radius = parseFloat(getComputedStyle(tile).borderStartStartRadius);
      if (Number.isFinite(radius) && radius !== this.#radius) {
        this.#radius = radius;
        // Straight to the surface: no second update (the template gives the same value from now on).
        const surface = this.renderRoot.querySelector<GlassSurface>('[part="surface"]');
        if (surface) surface.radius = radius;
      }
    }
    // A changed image fades in; the first image does not.
    const src = this.shownSrc;
    if (this.#shown !== undefined && (src ?? '') !== this.#shown) {
      const image = this.renderRoot.querySelector<HTMLElement>('[part="image"]');
      if (image) void this.#motion.run('state', { opacity: 1 }, { target: image, from: { opacity: 0 } });
    }
    this.#shown = src ?? '';
  }

  protected override render(): TemplateResult {
    const appearance = this.shownAppearance;
    const label = this.label?.trim() ?? '';
    const glass = appearance === 'clear' || appearance === 'tinted';
    const src = this.shownSrc;
    // The grayscale layer: the clear and tinted looks desaturate the image themselves when there is no `tinted-src`.
    const own = !this.tintedSrc;
    return html`<div part="base">
      <div part="tile" data-appearance=${appearance} data-desaturate=${glass && own ? 'true' : nothing}>
        ${glass
          ? html`<glass-surface
              part="surface"
              aria-hidden="true"
              .radius=${this.#radius ?? 'large'}
              .glassLevel=${resolveSetting(this, 'glassLevel')}
              .renderer=${resolveSetting(this, 'renderer')}
            ></glass-surface>`
          : nothing}
        <img part="image" src=${src ?? nothing} alt=${label ? '' : (this.alt ?? '')} draggable="false" />
        ${appearance === 'tinted' ? html`<div part="tint" aria-hidden="true"></div>` : nothing}
      </div>
      ${label ? html`<span part="label">${label}</span>` : nothing}
    </div>`;
  }

  /** The icon presses only while it is a trigger: inside a link or button, or with its own `role` or `tabindex`. */
  #isTrigger(): boolean {
    return this.hasAttribute('role') || this.hasAttribute('tabindex') || this.closest(TRIGGER_SELECTOR) !== null;
  }

  readonly #onSchemeChange = (): void => {
    // Only `auto` depends on the browser scheme.
    if (this.appearance === 'auto' || !(APP_ICON_APPEARANCES as readonly string[]).includes(this.appearance)) this.requestUpdate();
  };
}
