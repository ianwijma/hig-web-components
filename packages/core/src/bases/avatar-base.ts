import { css, html, svg, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { notifyNameText } from '../a11y/name-text';
import { GlassPreferencesController } from '../a11y/preferences';
import { devWarn } from '../config/dev';
import { GlassElement } from '../glass-element';
import { GlassImage } from '../components/image/image';
import { initialsFor } from '../locale/initials';
import { resolveLocale } from '../locale/resolve';

const SIZE_PROPERTY = '--_glass-avatar-px';

/** The size names. */
const SIZES = ['small', 'medium', 'large'] as const;

/** The avatar size: a name (`small`, `medium`, `large`: per platform, S03-d) or a number in px. */
export type GlassAvatarSize = (typeof SIZES)[number] | number | `${number}`;

/** How the circle is filled: the grey gradient, or a colour picked from the name. */
export type GlassAvatarTint = 'gray' | 'name';

/** The system colours a name can pick. Each has a `--glass-color-<name>-avatar` token. */
export type GlassAvatarTintName = 'red' | 'orange' | 'yellow' | 'green' | 'mint' | 'teal' | 'cyan' | 'blue' | 'indigo' | 'purple' | 'pink' | 'brown';

/** The system colours a name can pick, in hash order. */
export const AVATAR_TINTS: readonly GlassAvatarTintName[] = ['red', 'orange', 'yellow', 'green', 'mint', 'teal', 'cyan', 'blue', 'indigo', 'purple', 'pink', 'brown'];

/**
 * The colour a name picks: a stable hash (FNV-1a over the NFC, trimmed, locale lower-cased name) modulo 12.
 * Returns `undefined` when the name has no letter, so the caller uses grey.
 */
export function tintForName(name: string, locale: string): GlassAvatarTintName | undefined {
  if (initialsFor(name, locale) === '') return undefined;
  const normalised = name.normalize('NFC').trim().toLocaleLowerCase(locale);
  let hash = 0x811c9dc5;
  for (let index = 0; index < normalised.length; index++) {
    hash = Math.imul(hash ^ normalised.charCodeAt(index), 0x01000193) >>> 0;
  }
  return AVATAR_TINTS[hash % AVATAR_TINTS.length];
}

/**
 * Base class of the avatar components (B5). It owns `src`, `name`, `initials`, `label`, `size` and `tint`, the
 * initials, the switch between picture and initials, and the accessible name. It is abstract and has no tag.
 *
 * The initials (or the person glyph when there is nothing to show) are always drawn underneath. The picture, a
 * `glass-image`, sits on top and fades in when it has loaded, so while it loads and after it failed the initials
 * show, never a blank or a broken picture. A picture from the image cache shows at once. The error look of
 * `glass-image` is hidden here: the initials are the error look.
 *
 * The host is an image with the name as its accessible name. The inner image is decorative and the initials are
 * hidden from assistive technology, so the name is read once. Without a `label` or a `name` the host has no role
 * and a development build warns, unless it has `aria-hidden="true"`. An avatar next to the visible name should be
 * `aria-hidden="true"`.
 *
 * A subclass (the monogram lockup) may wrap the circle with a caption in its own `render()`: {@link renderAvatar} draws the circle.
 *
 * @csspart base - The circle.
 * @csspart image - The `glass-image` over the initials.
 * @csspart initials - The initials, or the person glyph.
 * @cssstate initials - Initials letters are shown under the picture (not the person glyph).
 * @cssstate image - A `src` or `srcset` is set.
 * @cssstate tinted - A colour picked from the name fills the circle (not the grey gradient).
 * @cssstate more-contrast - Increase Contrast is on (media query or the `contrast` setting). A 1 px ring keeps light avatars visible.
 * @cssstate platform-ios - The resolved platform is iOS. The size names use the iOS values.
 * @cssstate platform-macos - The resolved platform is macOS. The size names use the macOS values.
 *
 * @cssprop [--glass-avatar-size] - Diameter of the circle. Default: the `size`.
 * @cssprop [--glass-avatar-background] - Fill of the circle. Default: the grey gradient, or the colour of the name.
 * @cssprop [--glass-avatar-color=white] - Colour of the initials and the glyph.
 */
export abstract class GlassAvatarBase extends GlassElement {
  static dependencies = [GlassImage];

  static override styles: CSSResultGroup = css`
    :host {
      --_glass-avatar-size: var(--glass-avatar-size, var(--_glass-avatar-px, var(--glass-size-avatar-medium)));
      display: inline-block;
      box-sizing: border-box;
      inline-size: var(--_glass-avatar-size);
      block-size: var(--_glass-avatar-size);
      flex: none;
      vertical-align: middle;
    }
    :host([hidden]) {
      display: none;
    }
    .base {
      --_glass-avatar-fill: linear-gradient(to bottom, var(--glass-color-avatar-gray-top), var(--glass-color-avatar-gray-bottom));
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
      inline-size: 100%;
      block-size: 100%;
      overflow: hidden;
      border-radius: var(--glass-radius-capsule);
      background: var(--glass-avatar-background, var(--_glass-avatar-fill));
      /* glass-allow-value: initials are white on every avatar fill in both colour schemes (the fills are made for it, S03-c); there is no token for it */
      color: var(--glass-avatar-color, white);
      isolation: isolate;
    }
    .tint-red { --_glass-avatar-fill: var(--glass-color-red-avatar); }
    .tint-orange { --_glass-avatar-fill: var(--glass-color-orange-avatar); }
    .tint-yellow { --_glass-avatar-fill: var(--glass-color-yellow-avatar); }
    .tint-green { --_glass-avatar-fill: var(--glass-color-green-avatar); }
    .tint-mint { --_glass-avatar-fill: var(--glass-color-mint-avatar); }
    .tint-teal { --_glass-avatar-fill: var(--glass-color-teal-avatar); }
    .tint-cyan { --_glass-avatar-fill: var(--glass-color-cyan-avatar); }
    .tint-blue { --_glass-avatar-fill: var(--glass-color-blue-avatar); }
    .tint-indigo { --_glass-avatar-fill: var(--glass-color-indigo-avatar); }
    .tint-purple { --_glass-avatar-fill: var(--glass-color-purple-avatar); }
    .tint-pink { --_glass-avatar-fill: var(--glass-color-pink-avatar); }
    .tint-brown { --_glass-avatar-fill: var(--glass-color-brown-avatar); }
    .initials {
      position: relative;
      z-index: 0;
      font-size: calc(var(--_glass-avatar-size) * 0.4);
      font-weight: var(--glass-font-headline-weight);
      line-height: 1;
      white-space: nowrap;
      user-select: none;
      unicode-bidi: plaintext;
    }
    .glyph {
      display: block;
      inline-size: calc(var(--_glass-avatar-size) * 0.6);
      block-size: calc(var(--_glass-avatar-size) * 0.6);
      fill: currentColor;
    }
    .image {
      position: absolute;
      inset: 0;
      z-index: 1;
      display: block;
    }
    /* The initials are the error look and the placeholder: glass-image shows none of its own here. */
    .image::part(fallback) {
      display: none;
    }
    /* Increase Contrast: a ring, so a light picture or fill keeps its edge. It sits over the picture. */
    .base::after {
      content: '';
      position: absolute;
      inset: 0;
      z-index: 2;
      box-sizing: border-box;
      border-radius: inherit;
      pointer-events: none;
    }
    /* Increase Contrast (media query or setting): the darker grey, 4.5:1 for the white initials. */
    :host(:state(more-contrast)) .base:not([class*='tint-']) {
      --_glass-avatar-fill: linear-gradient(to bottom, var(--glass-color-avatar-gray-contrast-top), var(--glass-color-avatar-gray-contrast-bottom));
    }
    :host(:state(more-contrast)) .base::after {
      border: var(--glass-width-separator) solid var(--glass-color-label-tertiary);
    }
    @media (forced-colors: active) {
      .base {
        background: Canvas;
        color: CanvasText;
      }
      .base::after {
        border: var(--glass-width-separator) solid CanvasText;
      }
    }
  `;

  readonly #preferences = new GlassPreferencesController(this);

  /** Address of the picture. Passed to the inner `glass-image` (fit `cover`). */
  @property()
  accessor src: string | null = null;

  /** Candidate pictures with their widths or densities. Passed to the inner image. */
  @property()
  accessor srcset: string | null = null;

  /** Display widths for `srcset`. Passed to the inner image. */
  @property()
  accessor sizes: string | null = null;

  /** CORS mode of the request: `anonymous` or `use-credentials`. */
  @property({ attribute: 'crossorigin' })
  accessor crossOrigin: 'anonymous' | 'use-credentials' | '' | null = null;

  /** Referrer policy of the request, for example `no-referrer`. */
  @property({ attribute: 'referrerpolicy' })
  accessor referrerPolicy: string | null = null;

  /** `lazy` loads the picture when it comes near the viewport. Default: the browser's (`eager`). */
  @property()
  accessor loading: 'eager' | 'lazy' | null = null;

  /** The person's name: it makes the initials, picks the colour of `tint="name"`, and is the accessible name. */
  @property()
  accessor name = '';

  /** Initials shown as they are (trimmed, at most 3 characters), instead of the ones made from `name`. */
  @property()
  accessor initials = '';

  /** Accessible name when it must differ from `name`. */
  @property()
  accessor label = '';

  /** Diameter: `small`, `medium` (default) or `large` (30 / 42 / 60 px on iOS, 20 / 28 / 40 px on macOS), or a number in px. An invalid value warns and uses `medium`. */
  @property()
  accessor size: GlassAvatarSize = 'medium';

  /** Fill: `gray` (default, one grey gradient for everyone) or `name` (a system colour picked from the name; no name gives grey). */
  @property()
  accessor tint: GlassAvatarTint = 'gray';

  /** The letters to show: empty means the person glyph. */
  get resolvedInitials(): string {
    return initialsFor(this.name ?? '', resolveLocale(this), this.initials || undefined);
  }

  /** The colour name used for the fill, or `undefined` for the grey gradient. */
  get resolvedTint(): GlassAvatarTintName | undefined {
    return this.tint === 'name' ? tintForName(this.name ?? '', resolveLocale(this)) : undefined;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (changed.has('size')) this.#parseSize();
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
    this.setCustomState('initials', this.resolvedInitials !== '');
    this.setCustomState('image', Boolean(this.src || this.srcset));
    this.setCustomState('tinted', this.resolvedTint !== undefined);
    const accessibleName = this.label || this.name;
    if (accessibleName) {
      this.internals.role = 'img';
      this.internals.ariaLabel = accessibleName;
    } else {
      this.internals.role = 'none';
      this.internals.ariaLabel = null;
    }
  }

  /** @internal The accessible name, for a row that computes its name from content. */
  _nameText(): string {
    return this.label || this.name || '';
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (changed.has('name') || changed.has('label')) notifyNameText(this);
  }

  protected override firstUpdated(changed: PropertyValues): void {
    super.firstUpdated(changed);
    if (!(this.label || this.name) && this.getAttribute('aria-hidden') !== 'true') {
      devWarn(
        `<${this.localName}> has no name, so it has no role. Set name="..." or label="..." to name it, or aria-hidden="true" when the visible name is next to it.`,
      );
    }
  }

  #parseSize(): void {
    this.style.removeProperty(SIZE_PROPERTY);
    const raw = String(this.size ?? '').trim();
    if (raw === '' || raw === 'medium') return;
    if ((SIZES as readonly string[]).includes(raw)) {
      this.style.setProperty(SIZE_PROPERTY, `var(--glass-size-avatar-${raw})`);
      return;
    }
    const px = Number(raw);
    if (Number.isFinite(px) && px > 0) {
      // glass-allow-value: a px number is part of the public size API; there is no token for an arbitrary number
      this.style.setProperty(SIZE_PROPERTY, `${px}px`);
    } else {
      devWarn(`Invalid size "${raw}" on <${this.localName}>. Use "small", "medium", "large" or a number in px. Using medium.`);
    }
  }

  /** The person glyph (our own drawing): a head and shoulders. */
  protected renderGlyph(): TemplateResult {
    return html`<svg class="glyph" viewBox="0 0 24 24" aria-hidden="true">${svg`<circle cx="12" cy="8.5" r="4.5"/><path d="M3.5 22c0-4.7 3.8-8 8.5-8s8.5 3.3 8.5 8z"/>`}</svg>`;
  }

  /** The circle: initials or glyph underneath, the picture on top. */
  protected renderAvatar(): TemplateResult {
    const initials = this.resolvedInitials;
    const tint = this.resolvedTint;
    return html`<span class=${tint ? `base tint-${tint}` : 'base'} part="base"
      ><span class="initials" part="initials" dir="auto" aria-hidden="true">${initials || this.renderGlyph()}</span
      ><glass-image
        class="image"
        part="image"
        alt=""
        fit="cover"
        src=${ifDefined(this.src ?? undefined)}
        srcset=${ifDefined(this.srcset ?? undefined)}
        sizes=${ifDefined(this.sizes ?? undefined)}
        loading=${ifDefined(this.loading ?? undefined)}
        crossorigin=${ifDefined(this.crossOrigin ?? undefined)}
        referrerpolicy=${ifDefined(this.referrerPolicy ?? undefined)}
      ></glass-image
    ></span>`;
  }

  protected override render(): TemplateResult {
    return this.renderAvatar();
  }
}
