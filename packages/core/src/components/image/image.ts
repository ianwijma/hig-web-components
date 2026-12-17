import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { devWarn } from '../../config/dev';
import { GlassElement } from '../../glass-element';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { parseRadius, RADIUS_NAMES, type GlassRadiusName } from '../../tokens/radius';
import { imageStyles } from './image.styles';

const RADIUS_PROPERTY = '--_glass-image-radius';
const FIT_PROPERTY = '--_glass-image-fit';
const POSITION_PROPERTY = '--_glass-image-position';
const ASPECT_PROPERTY = '--_glass-image-aspect';

/** The `object-fit` values. */
const FITS = ['fill', 'contain', 'cover', 'none', 'scale-down'] as const;

/** How the picture fits the box (`object-fit`). */
export type GlassImageFit = (typeof FITS)[number];

/** The `radius` of `glass-image`: the names of `glass-surface` (G24a-d), or a number in px (as a number or a numeric string). */
export type GlassImageRadius = 'capsule' | GlassRadiusName | number | `${number}`;

/** The load states. At most one is set. */
const STATES = ['loading', 'loaded', 'error'] as const;

/** Properties that start a new load when they change (`load` and `error` come once for each load). `crossorigin`, `referrerpolicy` and `sizes` (with a `srcset`) make the browser load again too: see `#reloads`. */
const SOURCE_PROPERTIES = ['src', 'srcset'] as const;

/**
 * An image with the attributes of `<img>`, a rounded box, and a fade in when it has loaded.
 *
 * It wraps a native `<img>`, so `alt`, `loading`, `decoding` and the rest behave as they do there. While the image
 * loads, the box shows a neutral placeholder; the picture then fades in. A picture that is already in the page's
 * image cache shows at once, with no fade. When `src` changes, the old picture stays until the new one has loaded
 * and decoded, and the new one fades in over it. When the image fails, the box shows the error look and the inner
 * `<img>` with its `alt` stays in the accessibility tree.
 *
 * The host re-dispatches the `load` and `error` of the inner image (they do not leave the shadow root), once for each `src`.
 * The app sizes the host with CSS; `width` and `height` give the aspect ratio.
 *
 * @example
 * // <glass-image src="/photo.jpg" alt="A lighthouse at dusk" width="800" height="600" radius="medium"></glass-image>
 *
 * @tagname glass-image
 *
 * @csspart base - The box that holds the images and the fallback.
 * @csspart image - The inner `<img>`. During a `src` change there are two for a moment.
 * @csspart fallback - The placeholder (while loading) and the error look (after a failure).
 * @cssstate loading - The image is loading. The placeholder shows.
 * @cssstate loaded - The image has loaded and shows.
 * @cssstate error - The image failed to load. The error look shows.
 * @cssstate fallback-text - With `error`: the error look is the alt text.
 * @cssstate fallback-icon - With `error`: the error look is the "no picture" icon (`fallback="icon"`, or no alt text).
 * @cssstate platform-ios - The resolved platform is iOS. Radius names use the iOS values.
 * @cssstate platform-macos - The resolved platform is macOS. Radius names use the macOS values.
 *
 * @fires load - The image of the current `src` has loaded and decoded. Does not bubble, like `<img>`.
 * @fires error - The image of the current `src` failed to load. Does not bubble, like `<img>`.
 *
 * @cssprop [--glass-image-placeholder=var(--glass-color-fill-tertiary)] - Fill of the placeholder while the image loads and after it failed.
 */
export class GlassImage extends GlassElement {
  static tagName = 'glass-image';

  static override styles = [imageStyles];

  /** The load fade. Reduce Motion keeps it (it is a fade). `motion="none"` shows the image at once. */
  static motion: MotionMap = { enter: { token: 'fade' } };

  readonly #motion = new MotionController(this);

  /** Address of the image. Passed to the inner `<img>`. */
  @property()
  accessor src: string | null = null;

  /** Candidate images with their widths or densities. Passed to the inner `<img>`. */
  @property()
  accessor srcset: string | null = null;

  /** Display widths for `srcset`. Passed to the inner `<img>`. */
  @property()
  accessor sizes: string | null = null;

  /** Alternative text. `alt=""` marks the image as decorative. Without `alt` a development build warns. */
  @property()
  accessor alt: string | null = null;

  /** Intrinsic width in px. Together with `height` it gives the box its aspect ratio before the image has loaded. */
  @property({ type: Number })
  accessor width: number | null = null;

  /** Intrinsic height in px. Together with `width` it gives the box its aspect ratio before the image has loaded. */
  @property({ type: Number })
  accessor height: number | null = null;

  /** `lazy` loads the image when it comes near the viewport. Default: the browser's (`eager`). */
  @property()
  accessor loading: 'eager' | 'lazy' | null = null;

  /** Decoding hint of the inner `<img>`. */
  @property()
  accessor decoding: 'async' | 'sync' | 'auto' = 'async';

  /** Priority hint of the inner `<img>`: `high`, `low` or `auto`. */
  @property({ attribute: 'fetchpriority' })
  accessor fetchPriority: 'high' | 'low' | 'auto' | null = null;

  /** CORS mode of the request: `anonymous` or `use-credentials`. */
  @property({ attribute: 'crossorigin' })
  accessor crossOrigin: 'anonymous' | 'use-credentials' | '' | null = null;

  /** Referrer policy of the request, for example `no-referrer`. */
  @property({ attribute: 'referrerpolicy' })
  accessor referrerPolicy: string | null = null;

  /** How the picture fits the box (`object-fit`): `fill`, `contain`, `cover`, `none` or `scale-down`. An invalid value warns and uses `fill`. */
  @property()
  accessor fit: GlassImageFit = 'fill';

  /** Where the picture sits in the box (`object-position`), for example `top` or `20% 80%`. An invalid value warns and uses `center`. */
  @property()
  accessor position = 'center';

  /**
   * Corner radius: `0` (the default when unset), `capsule`, a name by use (`control`, `field`, `menu`, `popover`,
   * `sheet`, `alert`), a size name (`small`, `medium`, `large`), or a number in px. A name is the token
   * `--glass-radius-<name>`, so it follows the platform. An invalid value warns and uses `0`.
   */
  @property()
  accessor radius: GlassImageRadius | null = null;

  /**
   * What the box shows after a failure: `text` (the default) shows the `alt` text, `icon` shows a "no picture" icon.
   * `text` with a missing or empty `alt` shows the icon too. An invalid value warns and uses `text`.
   */
  @property()
  accessor fallback: 'text' | 'icon' = 'text';

  /** True while the state is `error`. */
  #errored = false;
  #fitObserver: ResizeObserver | undefined;
  /** Counts loads. The result of a load that is not the latest is ignored. */
  #sequence = 0;
  /** The picture on show (loaded). `null` while nothing has loaded, or after a failure. */
  #shown: HTMLImageElement | null = null;
  /** The image of the latest load, whether it is still loading, loaded or failed. */
  #pending: HTMLImageElement | null = null;
  /** Images whose result (loaded or failed) has been used. A later `load` of the same image is ignored. */
  readonly #settled = new WeakSet<HTMLImageElement>();
  /** The settled images that failed. */
  readonly #failed = new WeakSet<HTMLImageElement>();
  #started = false;

  /**
   * True when the image of the current `src` has finished loading. Like a native `<img>`, the getters follow the
   * current `src`: during a swap they read the new image (still loading: `complete` is false), not the old one on show.
   */
  get complete(): boolean {
    return this.#pending?.complete ?? !(this.src || this.srcset);
  }

  /** Width of the picture of the current `src` in px, or 0. */
  get naturalWidth(): number {
    return this.#pending?.naturalWidth ?? 0;
  }

  /** Height of the picture of the current `src` in px, or 0. */
  get naturalHeight(): number {
    return this.#pending?.naturalHeight ?? 0;
  }

  /** The address the browser chose from `src` and `srcset`, or an empty string. */
  get currentSrc(): string {
    return this.#pending?.currentSrc ?? '';
  }

  protected override render(): TemplateResult {
    return html`<span class="base" part="base"><span class="fallback" part="fallback" aria-hidden="true">${this.renderFallback()}</span></span>`;
  }

  /**
   * What the `fallback` part holds: the alt text and the "no picture" icon. CSS shows one of them by state
   * (`fallback-text` or `fallback-icon`). The whole part is `aria-hidden`: the inner `<img alt>` is read, so the alt is heard once.
   */
  protected renderFallback(): TemplateResult | typeof nothing {
    return html`<span class="fallback-text"><span class="fallback-copy">${this.alt}</span></span><span class="fallback-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" focusable="false"><rect x="3" y="4" width="18" height="16" rx="3"></rect><circle cx="9" cy="10" r="1.5"></circle><path d="m3.5 17 5-4.5 4 3.5 3-2.5 5 4.5"></path><path d="M4 4l16 16"></path></svg></span>`;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (changed.has('radius')) this.#parseRadius();
    if (changed.has('fit')) this.#parseFit();
    if (changed.has('position')) this.#parsePosition();
    if (changed.has('width') || changed.has('height')) this.#parseAspect();
    if (changed.has('fallback')) {
      const raw = String(this.fallback ?? '').trim();
      if (raw !== '' && raw !== 'text' && raw !== 'icon') devWarn(`Invalid fallback "${raw}" on <glass-image>. Use "text" or "icon". Using text.`);
    }
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated) this.#observeFit();
  }

  override disconnectedCallback(): void {
    this.#fitObserver?.disconnect();
    this.#fitObserver = undefined;
    super.disconnectedCallback();
  }

  /** Keeps the line clamp of the alt text in step with the box height. */
  #observeFit(): void {
    if (this.#fitObserver || typeof ResizeObserver === 'undefined') return;
    const box = this.renderRoot.querySelector<HTMLElement>('.fallback-text');
    if (!box) return;
    this.#fitObserver = new ResizeObserver(() => this.#fitLines());
    this.#fitObserver.observe(box);
  }

  /** Sets the number of lines of the alt text that fit the box (at least one). The rest is cut off. */
  #fitLines(): void {
    const box = this.renderRoot.querySelector<HTMLElement>('.fallback-text');
    const copy = this.renderRoot.querySelector<HTMLElement>('.fallback-copy');
    if (!box || !copy || !this.#errored) return;
    const boxStyle = getComputedStyle(box);
    const inner = box.clientHeight - parseFloat(boxStyle.paddingTop) - parseFloat(boxStyle.paddingBottom);
    const copyStyle = getComputedStyle(copy);
    const lineHeight = parseFloat(copyStyle.lineHeight) || (parseFloat(copyStyle.fontSize) || 13) * 1.25;
    copy.style.setProperty('--_glass-image-lines', String(Math.max(1, Math.floor(inner / lineHeight))));
  }

  /** The look of the error state: `fallback-text` or `fallback-icon`. Neither outside the error state. */
  #syncFallback(): void {
    const icon = this.fallback === 'icon' || !this.alt?.trim();
    this.setCustomState('fallback-text', this.#errored && !icon);
    this.setCustomState('fallback-icon', this.#errored && icon);
    if (this.#errored && !icon) this.#fitLines();
  }

  protected override firstUpdated(changed: PropertyValues): void {
    super.firstUpdated(changed);
    if (this.alt === null) {
      devWarn('<glass-image> has no alt. Set alt="..." to describe the image, or alt="" when it is decorative.');
    }
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (!this.#started || SOURCE_PROPERTIES.some((name) => changed.has(name)) || this.#reloads(changed)) {
      this.#started = true;
      this.#start();
    } else {
      for (const image of this.#images()) this.#applyPassive(image);
    }
    this.#observeFit();
    this.#syncFallback();
  }

  /** True when a changed attribute makes the browser load the picture again (`sizes` only matters with a `srcset`). The reload is tracked like a new `src`. */
  #reloads(changed: PropertyValues): boolean {
    return changed.has('crossOrigin') || changed.has('referrerPolicy') || (changed.has('sizes') && Boolean(this.srcset));
  }

  #base(): HTMLElement {
    return this.renderRoot.querySelector<HTMLElement>('.base')!;
  }

  #images(): HTMLImageElement[] {
    return [...this.renderRoot.querySelectorAll<HTMLImageElement>('.image')];
  }

  #parseRadius(): void {
    this.style.removeProperty(RADIUS_PROPERTY);
    const parsed = parseRadius(this.radius);
    if (parsed.kind === 'name') {
      this.style.setProperty(RADIUS_PROPERTY, `var(--glass-radius-${parsed.name})`);
    } else if (parsed.kind === 'capsule') {
      this.style.setProperty(RADIUS_PROPERTY, 'var(--glass-radius-capsule)');
    } else if (parsed.kind === 'px') {
      // glass-allow-value: a px number is part of the public radius API; there is no token for an arbitrary number
      this.style.setProperty(RADIUS_PROPERTY, `${parsed.px}px`);
    } else if (parsed.kind === 'invalid') {
      devWarn(
        `Invalid radius "${parsed.raw}" on <glass-image>. Use "capsule", ${RADIUS_NAMES.map((name) => `"${name}"`).join(', ')} or a number in px. Using 0.`,
      );
    }
  }

  #parseFit(): void {
    const raw = String(this.fit ?? '').trim();
    if (raw === '' || raw === 'fill') {
      this.style.removeProperty(FIT_PROPERTY);
    } else if ((FITS as readonly string[]).includes(raw)) {
      this.style.setProperty(FIT_PROPERTY, raw);
    } else {
      devWarn(`Invalid fit "${raw}" on <glass-image>. Use ${FITS.map((name) => `"${name}"`).join(', ')}. Using fill.`);
      this.style.removeProperty(FIT_PROPERTY);
    }
  }

  #parsePosition(): void {
    const raw = String(this.position ?? '').trim();
    if (raw === '' || raw === 'center') {
      this.style.removeProperty(POSITION_PROPERTY);
    } else if (typeof CSS === 'undefined' || CSS.supports('object-position', raw)) {
      this.style.setProperty(POSITION_PROPERTY, raw);
    } else {
      devWarn(`Invalid position "${raw}" on <glass-image>. Using center.`);
      this.style.removeProperty(POSITION_PROPERTY);
    }
  }

  #parseAspect(): void {
    const { width, height } = this;
    if (width !== null && height !== null && Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) {
      this.style.setProperty(ASPECT_PROPERTY, `${width} / ${height}`);
    } else {
      this.style.removeProperty(ASPECT_PROPERTY);
    }
  }

  #setState(name: (typeof STATES)[number] | null): void {
    for (const state of STATES) this.setCustomState(state, state === name);
    this.#errored = name === 'error';
    this.#syncFallback();
  }

  static #setAttribute(image: HTMLImageElement, name: string, value: string | number | null | undefined): void {
    if (value === null || value === undefined || (typeof value === 'number' && !Number.isFinite(value))) image.removeAttribute(name);
    else if (image.getAttribute(name) !== String(value)) image.setAttribute(name, String(value));
  }

  /** The attributes that do not start a new load (the ones that do are listed in `#reloads`, and are set on every new image too). */
  #applyPassive(image: HTMLImageElement): void {
    GlassImage.#setAttribute(image, 'alt', this.alt);
    GlassImage.#setAttribute(image, 'width', this.width);
    GlassImage.#setAttribute(image, 'height', this.height);
    GlassImage.#setAttribute(image, 'loading', this.loading);
    GlassImage.#setAttribute(image, 'decoding', this.decoding);
    GlassImage.#setAttribute(image, 'fetchpriority', this.fetchPriority);
    GlassImage.#setAttribute(image, 'crossorigin', this.crossOrigin);
    GlassImage.#setAttribute(image, 'referrerpolicy', this.referrerPolicy);
    GlassImage.#setAttribute(image, 'sizes', this.sizes);
  }

  /** Starts the load of the current source on a new `<img>`. A load that is still running is left behind: its result is ignored. */
  #start(): void {
    const sequence = ++this.#sequence;
    const base = this.#base();
    // The `fading` class (placeholder under a half-faded first image) stays until an image is fully committed.
    const previous = this.#pending;
    if (previous && previous !== this.#shown) {
      if (this.#settled.has(previous) && !this.#failed.has(previous)) {
        // It is loaded and half faded in over the old picture: it is the newest picture, so it takes over now.
        this.#motion.stop();
        this.#shown?.remove();
        previous.classList.remove('incoming');
        previous.style.opacity = '1';
        base.classList.remove('fading');
        this.#shown = previous;
      } else previous.remove();
    }
    this.#pending = null;
    if (!this.src && !this.srcset) {
      // Nothing to show: no image, no state.
      base.classList.remove('fading');
      for (const image of this.#images()) image.remove();
      this.#shown = null;
      this.#setState(null);
      return;
    }
    const image = document.createElement('img');
    image.className = 'image';
    image.setAttribute('part', 'image');
    // A second image over the one on show, only until the new one has faded in.
    if (this.#shown) image.classList.add('incoming');
    image.style.opacity = '0';
    this.#applyPassive(image);
    GlassImage.#setAttribute(image, 'srcset', this.srcset);
    image.addEventListener('load', () => void this.#onLoad(image, sequence));
    image.addEventListener('error', () => this.#onError(image, sequence));
    base.insertBefore(image, base.querySelector('.fallback'));
    this.#pending = image;
    GlassImage.#setAttribute(image, 'src', this.src);
    // Already in the page's image cache: no placeholder, no fade. The `load` that comes anyway is ignored (the image is settled).
    // A cached image of size 0 (a viewBox-only SVG) cannot be told from a broken one here, so it waits for its `load` or `error`.
    const cached = (): boolean => image.complete && image.naturalWidth > 0;
    if (cached()) {
      this.#commit(image, sequence, false);
      return;
    }
    if (!this.#shown) this.#setState('loading');
    // Firefox looks in its image cache a microtask later, so look again once. Still before the next frame.
    queueMicrotask(() => {
      if (sequence === this.#sequence && !this.#settled.has(image) && cached()) this.#commit(image, sequence, false);
    });
  }

  async #onLoad(image: HTMLImageElement, sequence: number): Promise<void> {
    if (sequence !== this.#sequence || this.#settled.has(image)) return;
    // `load` means the picture is good. Do not test `naturalWidth`: an SVG with only a viewBox reports 0 and is still fine.
    try {
      await image.decode();
    } catch {
      // Some sources (SVG) reject. The fade still runs.
    }
    if (sequence !== this.#sequence || this.#settled.has(image)) return;
    this.#commit(image, sequence, true);
  }

  /** The image is ready: it takes over, with a fade or at once. */
  #commit(image: HTMLImageElement, sequence: number, fade: boolean): void {
    this.#settled.add(image);
    const old = this.#shown !== image ? this.#shown : null;
    const base = this.#base();
    this.#setState('loaded');
    const finish = (): void => {
      old?.remove();
      image.classList.remove('incoming');
      base.classList.remove('fading');
      this.#shown = image;
    };
    if (!fade) {
      image.style.opacity = '1';
      finish();
    } else {
      if (!old) {
        // The placeholder stays under the picture while it fades in. The first picture is on show from now on.
        base.classList.add('fading');
        this.#shown = image;
      }
      void this.#motion.run('enter', { opacity: 1 }, { target: image, from: { opacity: 0 } }).then(() => {
        if (sequence === this.#sequence) finish();
      });
    }
    this.dispatchEvent(new Event('load'));
  }

  #onError(image: HTMLImageElement, sequence: number): void {
    if (sequence !== this.#sequence || this.#settled.has(image)) return;
    this.#settled.add(image);
    this.#failed.add(image);
    // The failed image is the only one left, hidden. It keeps its `alt` in the accessibility tree.
    for (const other of this.#images()) if (other !== image) other.remove();
    image.classList.remove('incoming');
    image.style.opacity = '0';
    this.#base().classList.remove('fading');
    this.#shown = null;
    this.#setState('error');
    this.dispatchEvent(new Event('error'));
  }
}
