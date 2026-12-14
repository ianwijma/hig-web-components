import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';
import { devWarn } from '../../config/dev';
import { resolveSetting } from '../../config/resolve';
import { GlassElement } from '../../glass-element';
import {
  setGlassBackdrop,
  setGlassHtmlBackdrop,
  touchGlassHtmlBackdrop,
  type GlassBackdropGradient,
  type GlassBackdropSource,
  type GlassHtmlBackdropLayer,
} from '../../glass/backdrop';
import { captureLayer, requestLayerPaint, supportsHtmlInCanvas } from '../../glass/html-in-canvas';
import { backdropStyles } from './backdrop.styles';

/** Reads the `gradient` attribute: JSON of a {@link GlassBackdropGradient}. Anything else is ignored with a dev warning. */
function parseGradient(raw: string | null): GlassBackdropGradient | null {
  if (raw === null || raw.trim() === '') return null;
  try {
    const value = JSON.parse(raw) as Partial<GlassBackdropGradient> | null;
    if (value && (value.type === 'linear' || value.type === 'radial') && Array.isArray(value.stops)) {
      return value as GlassBackdropGradient;
    }
  } catch {
    // Falls through to the warning.
  }
  devWarn(`Invalid gradient "${raw}" on <glass-backdrop>. Use JSON like {"type":"linear","angle":135,"stops":[[0,"red"],[1,"blue"]]}.`);
  return null;
}

/** The same gradient as CSS, so the page shows what the WebGL renderer samples. */
function toCss(gradient: GlassBackdropGradient): string {
  const stops = gradient.stops.map(([offset, color]) => `${color} ${offset * 100}%`).join(', ');
  if (gradient.type === 'radial') return `radial-gradient(circle at center, ${stops})`;
  return `linear-gradient(${gradient.angle ?? 180}deg, ${stops})`;
}

/**
 * Declares what is behind the glass for the WebGL renderer, and shows it (D: G10-a, G10-d). The element fills itself
 * with its backdrop: the `src` image, else the first slotted `img`, `video` or `canvas`, else the `gradient`.
 * It calls `setGlassBackdrop(source, { element: this })`, so it is a scope: the glass surfaces inside it use this
 * backdrop, mapped to this element's box, and surfaces in a nested backdrop use the nearest one. Several backdrops
 * can be on the page at once; it never depends on which one was set last. It clears its own scope when it leaves the page.
 * The backdrop is decorative: it is hidden from assistive technology.
 *
 * With `webglBackdrop="html-in-canvas"` (on the element, an area or `configure()`) and a browser that supports
 * html-in-canvas (D: G10-e), the content of the `live` slot is the texture source, so the glass can refract live DOM.
 * Elsewhere that setting makes the surfaces use CSS.
 *
 * @tagname glass-backdrop
 * @slot - An `img`, `video` or `canvas` that is the backdrop, and any content that sits on it (such as glass surfaces).
 * @slot live - Live DOM that is the backdrop for `webglBackdrop="html-in-canvas"`. It is always shown; surfaces do not belong here.
 * @csspart fill - The gradient layer.
 * @csspart media - The image of the `src` attribute.
 * @csspart canvas - The html-in-canvas layer that shows the `live` slot.
 */
export class GlassBackdrop extends GlassElement {
  static tagName = 'glass-backdrop';

  static override styles = backdropStyles;

  /**
   * URL of an image that is the backdrop. It is loaded with CORS (`crossorigin="anonymous"`) so WebGL can read it.
   * If that fails, it is loaded again without CORS: the page still shows it, but WebGL cannot use it, and the
   * surfaces inside use CSS.
   */
  @property()
  accessor src: string | null = null;

  /** A gradient that is the backdrop. As an attribute it is JSON: `{"type":"linear","angle":135,"stops":[[0,"red"],[1,"blue"]]}`. */
  @property({ attribute: 'gradient', converter: { fromAttribute: parseGradient } })
  accessor gradient: GlassBackdropGradient | null = null;

  #published = false;
  /** False after the image failed with CORS and was loaded again without it. */
  #cors = true;
  #lastSrc: string | null = null;
  #layer: GlassHtmlBackdropLayer | null = null;
  #resize: ResizeObserver | undefined;

  /** The gradient, also when a tool (Storybook controls) assigned the JSON text to the property. */
  #gradient(): GlassBackdropGradient | null {
    const value: unknown = this.gradient;
    return typeof value === 'string' ? parseGradient(value) : this.gradient;
  }

  #htmlMode(): boolean {
    return resolveSetting(this, 'webglBackdrop') === 'html-in-canvas' && supportsHtmlInCanvas();
  }

  protected override render(): TemplateResult {
    const gradient = this.#gradient();
    return html`${gradient
        ? html`<div class="fill" part="fill" aria-hidden="true" style=${styleMap({ background: toCss(gradient) })}></div>`
        : nothing}
      ${this.src
        ? html`<img
            class="media"
            part="media"
            alt=""
            aria-hidden="true"
            crossorigin=${this.#cors ? 'anonymous' : nothing}
            src=${this.src}
            @load=${this.#publish}
            @error=${this.#imageError}
          />`
        : nothing}
      ${this.#htmlMode()
        ? html`<canvas class="live" part="canvas" content="drawable"><div class="live-content" drawable><slot name="live"></slot></div></canvas>`
        : html`<slot name="live"></slot>`}
      <slot @slotchange=${this.#publish}></slot>`;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // A reconnected element has rendered before, so `updated` will not run again.
    if (this.hasUpdated) this.#publish();
  }

  override disconnectedCallback(): void {
    this.#clear();
    this.#stopLayer();
    this.#published = false;
    super.disconnectedCallback();
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (changed.has('src') && this.src !== this.#lastSrc) {
      this.#lastSrc = this.src;
      this.#cors = true;
    }
    this.#syncLayer();
    if (!this.#published || changed.has('src') || changed.has('gradient')) this.#publish();
  }

  #source(): GlassBackdropSource | null {
    if (this.src) return this.renderRoot.querySelector<HTMLImageElement>('img.media');
    const slot = this.renderRoot.querySelector<HTMLSlotElement>('slot:not([name])');
    const media = slot?.assignedElements({ flatten: true }).find((element) => element.matches('img, video, canvas'));
    return (media as HTMLImageElement | HTMLVideoElement | HTMLCanvasElement | undefined) ?? this.#gradient();
  }

  /** Clears only this element's scope; other scopes and the page default stay. */
  #clear(): void {
    setGlassBackdrop(null, { element: this });
  }

  #publish = (): void => {
    if (!this.isConnected) return;
    this.#published = true;
    const source = this.#source();
    if (source) setGlassBackdrop(source, { element: this, unavailable: !this.#cors });
    else this.#clear();
  };

  /** The `src` image failed with CORS: load it again without, so the page shows it. WebGL cannot read it then. */
  #imageError = (): void => {
    if (!this.#cors) return;
    this.#cors = false;
    this.requestUpdate();
    this.#publish();
  };

  // html-in-canvas (D: G10-e)

  #syncLayer(): void {
    const canvas = this.renderRoot.querySelector<HTMLCanvasElement>('canvas.live');
    if (!canvas) {
      this.#stopLayer();
      return;
    }
    if (this.#layer?.canvas === canvas) return;
    this.#stopLayer();
    const element = canvas.querySelector<HTMLElement>('.live-content')!;
    const layer: GlassHtmlBackdropLayer = { canvas, element, image: null };
    this.#layer = layer;
    canvas.addEventListener('paint', this.#paint);
    // The canvas grid is in device pixels; setting its size clears it, so ask for a paint afterwards.
    this.#resize = new ResizeObserver(([entry]) => {
      if (!entry) return;
      canvas.width = Math.max(1, Math.round(entry.contentRect.width * devicePixelRatio));
      canvas.height = Math.max(1, Math.round(entry.contentRect.height * devicePixelRatio));
      requestLayerPaint(canvas);
    });
    this.#resize.observe(canvas);
    setGlassHtmlBackdrop(this, layer);
    requestLayerPaint(canvas);
  }

  #stopLayer(): void {
    const layer = this.#layer;
    if (!layer) return;
    this.#layer = null;
    layer.canvas.removeEventListener('paint', this.#paint);
    this.#resize?.disconnect();
    this.#resize = undefined;
    setGlassHtmlBackdrop(this, null);
  }

  /** The live DOM painted: show it on the canvas (the page sees it) and take the snapshot the texture is made from. */
  #paint = (): void => {
    const layer = this.#layer;
    if (!layer) return;
    const context = layer.canvas.getContext('2d') as (CanvasRenderingContext2D & { drawElementImage?: (...args: unknown[]) => void }) | null;
    context?.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
    context?.drawElementImage?.(layer.element, 0, 0, layer.canvas.width, layer.canvas.height);
    layer.image = captureLayer(layer);
    touchGlassHtmlBackdrop(this);
  };
}
