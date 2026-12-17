import { GlassAvatarBase } from '../../bases/avatar-base';

/**
 * A round picture of a person. Without a picture, or while it loads or after it failed, it shows the person's
 * initials on a grey gradient (or on a colour picked from the name with `tint="name"`). With nothing to show, a
 * person glyph is drawn.
 *
 * The initials are the first letter of the first and of the last word of `name` ("Ian van Wijma" gives "IW"), or
 * the first letter alone for one word or a script without case ("李小龙" gives "李"). `initials` overrides them.
 * The picture is a `glass-image` with `fit="cover"` that fades in; one from the image cache shows at once.
 *
 * It is an image named by `label` or `name`. Next to the visible name, set `aria-hidden="true"` on it.
 *
 * @example
 * // <glass-avatar name="Ian van Wijma" src="/ian.jpg" size="large"></glass-avatar>
 *
 * @tagname glass-avatar
 *
 * @csspart base - The circle.
 * @csspart image - The picture (`glass-image`) over the initials.
 * @csspart initials - The initials, or the person glyph.
 * @cssstate initials - Initials letters are shown under the picture (not the person glyph).
 * @cssstate image - A `src` or `srcset` is set.
 * @cssstate more-contrast - Increase Contrast is on (media query or the `contrast` setting). A 1 px ring keeps light avatars visible.
 * @cssstate platform-ios - The resolved platform is iOS. The size names are 30 / 42 / 60 px.
 * @cssstate platform-macos - The resolved platform is macOS. The size names are 20 / 28 / 40 px.
 *
 * @attr {string} src - Address of the picture.
 * @attr {string} srcset - Candidate pictures with their widths or densities.
 * @attr {string} sizes - Display widths for `srcset`.
 * @attr {'anonymous' | 'use-credentials'} crossorigin - CORS mode of the picture request.
 * @attr {string} referrerpolicy - Referrer policy of the picture request.
 * @attr {'eager' | 'lazy'} loading - `lazy` loads the picture near the viewport.
 * @attr {string} name - The person's name: makes the initials, picks the colour of `tint="name"`, and is the accessible name.
 * @attr {string} initials - Initials shown as they are (at most 3 characters), instead of the ones made from `name`.
 * @attr {string} label - Accessible name when it must differ from `name`.
 * @attr {'small' | 'medium' | 'large' | number} size - Diameter: a name (30 / 42 / 60 px on iOS, 20 / 28 / 40 px on macOS) or px. Default `medium`.
 * @attr {'gray' | 'name'} tint - Fill: the grey gradient (default) or a colour picked from the name.
 *
 * @cssprop [--glass-avatar-size] - Diameter of the circle. Default: the `size`.
 * @cssprop [--glass-avatar-background] - Fill of the circle. Default: the grey gradient, or the colour of the name.
 * @cssprop [--glass-avatar-color=white] - Colour of the initials and the glyph.
 */
export class GlassAvatar extends GlassAvatarBase {
  static tagName = 'glass-avatar';
}
