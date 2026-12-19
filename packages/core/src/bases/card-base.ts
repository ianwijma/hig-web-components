// Card base (B5, S46). The documentation is on the class below.
import { css, html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassLabelController } from '../a11y/label';
import { GlassPreferencesController } from '../a11y/preferences';
import { GlassSurface } from '../components/surface/surface';
import { resolveSetting } from '../config/resolve';
import type { GlassLevel } from '../config/settings';
import type { GlassElementClass } from '../define';
import { GlassElement } from '../glass-element';
import { MotionController } from '../motion/motion-controller';
import type { MotionMap } from '../motion/motion-map';

/** The radius of the surface when the token cannot be read (a host that has no styles yet): the macOS widget radius. */
const FALLBACK_RADIUS = 20;

/** Shared styles of the card family. A subclass puts its own styles after them. */
export const cardBaseStyles = css`
  :host {
    --_glass-card-radius: var(--glass-radius-card);
    --_glass-card-padding: var(--glass-space-content);
    display: block;
    box-sizing: border-box;
    color: var(--glass-color-label);
  }
  :host([hidden]) {
    display: none;
  }
  [part='base'] {
    position: relative;
    display: block;
    box-sizing: border-box;
    inline-size: 100%;
    block-size: 100%;
    margin: 0;
    border-radius: var(--_glass-card-radius);
    color: inherit;
    font: inherit;
    letter-spacing: inherit;
  }
  [part='surface'] {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    pointer-events: none;
  }
  [part='content'] {
    position: relative;
    box-sizing: border-box;
    block-size: 100%;
    padding: var(--_glass-card-padding);
    border-radius: inherit;
  }
  /* Increase Contrast: a thin outline, so the edge of the glass does not rest on a faint fill. */
  :host(:state(more-contrast)) [part='base'] {
    outline: var(--glass-width-separator) solid var(--glass-color-label-tertiary);
    outline-offset: calc(-1 * var(--glass-width-separator));
  }
  /* Forced colours: no glass, a plain framed card. */
  @media (forced-colors: active) {
    [part='surface'] {
      display: none;
    }
    [part='base'] {
      forced-color-adjust: none;
      border: var(--glass-width-separator) solid CanvasText;
      background: Canvas;
      color: CanvasText;
    }
  }
`;

/**
 * Base class of the glass card family (B5, S46): `glass-widget` (C7-01) and, later, the Live Activity card (C7-02, S47) and
 * the notification banner (C7-08, S48). It is abstract and never registered (conventions: bases). The plain
 * `glass-card` (S18) is not glass and does not use it.
 *
 * It holds what the family shares:
 *
 * - the render skeleton: `<article part="base">` with a `glass-surface` background layer (`part="surface"`) and a
 *   content box (`part="content"`) with the default slot;
 * - the label wiring: the `label` attribute, else `aria-label`, `aria-labelledby` and `aria-describedby` of the host,
 *   name the article (a card is named by its content when it has none of them);
 * - the content padding and the corner radius as the custom properties `--_glass-card-padding` and `--_glass-card-radius`
 *   (a subclass sets them from its own tokens);
 * - the glass setting passthrough: `glass-level` and `renderer` (settings, resolved on the host and handed to the surface,
 *   which sits in the shadow root and would not see them);
 * - the motion map: `enter` and `exit` (a fade, run by the container that adds or removes the card, like S18-q) and
 *   `state` (a cross-fade of the content when it changes, see `crossFade`).
 *
 * A subclass sets its statics and calls `renderCard` from `render()`:
 *
 * ```ts
 * class GlassThing extends GlassCardBase {
 *   static tagName = 'glass-thing';
 *   static override styles = [cardBaseStyles, thingStyles];
 *   protected override render() { return this.renderCard(html`<slot></slot>`); }
 * }
 * ```
 *
 * The surface radius is read from `--_glass-card-radius` when the card updates (the `svg` and `webgl` renderers need the
 * resolved px, like `glass-surface`), so a subclass changes it with CSS and the card follows after its next update.
 *
 * @csspart base - The `<article>`.
 * @csspart surface - The glass surface behind the content.
 * @csspart content - The wrapper of the content slot. It is what the `state` cross-fade moves.
 * @cssstate more-contrast - Increase Contrast is on (media query or the `contrast` setting). The card has an outline.
 *
 * @attr {string} label - The accessible name of the card. `aria-label` and `aria-labelledby` of the host win.
 * @attr {string} glass-level - See-through level (setting): `frosted`, `thick`, `regular`, `thin` or `clear`.
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Glass method (setting).
 */
export abstract class GlassCardBase extends GlassElement {
  /** The classes `define()` registers with the card: the glass surface. A subclass lists its own children as well. */
  static dependencies: readonly GlassElementClass[] = [GlassSurface];

  /**
   * `enter` and `exit` are declared for the container that adds or removes a card (the registry lists them); the card runs
   * none of them. `state` is the cross-fade of the content (see {@link GlassCardBase.crossFade}). A subclass that adds
   * keys spreads this map.
   */
  static motion: MotionMap = {
    enter: { token: 'fade' },
    exit: { token: 'fade' },
    state: { token: 'fade' },
  };

  /** The motion controller. Protected: a public `motion` would shadow the `motion` setting. */
  protected readonly motionController = new MotionController(this);

  readonly #preferences = new GlassPreferencesController(this);
  #slotted: readonly Node[] = [];
  #radius = FALLBACK_RADIUS;

  constructor() {
    super();
    // `aria-label`, `aria-labelledby` and `aria-describedby` of the host name and describe the article; `label` is the last name.
    new GlassLabelController(this, () => this.renderRoot?.querySelector('[part="base"]'), {
      // A removed `label` attribute sets the property to `null`.
      fallbackName: () => (this.label ?? '').trim() || null,
    });
  }

  /** The accessible name of the card. Without it and without `aria-label` the article is named by its content. */
  @property({ reflect: true })
  accessor label = '';

  /** The corner radius of the surface in px, read from `--_glass-card-radius` at the last update. */
  protected get surfaceRadiusPx(): number {
    return this.#radius;
  }

  /** Whether the glass surface is drawn. A subclass answers false for a look without a background. */
  protected showSurface(): boolean {
    return true;
  }

  /**
   * The glass level of the surface. The surface sits in the shadow root and does not see the class default, so the host
   * resolves it (own value, area, `configure()`, class default, global default) and hands it down. A subclass may force one.
   */
  protected surfaceLevel(): GlassLevel {
    return resolveSetting(this, 'glassLevel');
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
    this.#radius = this.#readRadius();
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    // A property that is reflected to an attribute (a subclass `family`) changes the radius in CSS only after `willUpdate`:
    // read it again and hand it to the surface at once (no second update).
    const radius = this.#readRadius();
    if (radius !== this.#radius) {
      this.#radius = radius;
      const surface = this.renderRoot?.querySelector<GlassSurface>('[part="surface"]');
      if (surface) surface.radius = radius;
    }
  }

  protected override firstUpdated(changed: PropertyValues): void {
    super.firstUpdated(changed);
    // The initial content is not a change: only later changes of what is slotted cross-fade.
    this.#slotted = this.#assigned();
  }

  /**
   * The card skeleton. Call it from `render()`. `content` goes in the content box (usually `<slot></slot>`), `behind` goes
   * between the surface and the content (a full-bleed background such as the widget `background` slot).
   */
  protected renderCard(content: TemplateResult, behind: TemplateResult | typeof nothing = nothing): TemplateResult {
    return html`<article part="base">
      ${this.showSurface()
        ? html`<glass-surface
            part="surface"
            aria-hidden="true"
            .radius=${this.#radius}
            .glassLevel=${this.surfaceLevel()}
            .renderer=${resolveSetting(this, 'renderer')}
          ></glass-surface>`
        : nothing}
      ${behind}
      <div part="content" @slotchange=${this.#onSlotChange}>${content}</div>
    </article>`;
  }

  /**
   * Cross-fades the content: it fades in from transparent with the `state` entry of the motion map. Run when what is
   * slotted changes; a subclass calls it when it changes the content itself (a new value, a new state). Under Reduce
   * Motion it is still a fade, with `motion="none"` the content just changes. Resolves with false when interrupted.
   */
  protected crossFade(): Promise<boolean> {
    const content = this.renderRoot?.querySelector<HTMLElement>('[part="content"]');
    if (!content) return Promise.resolve(false);
    return this.motionController.run('state', { opacity: 1 }, { target: content, from: { opacity: 0 } });
  }

  #assigned(): readonly Node[] {
    const slot = this.renderRoot?.querySelector<HTMLSlotElement>('[part="content"] slot:not([name])');
    return slot ? slot.assignedNodes({ flatten: true }) : [];
  }

  #onSlotChange = (): void => {
    const now = this.#assigned();
    const same = now.length === this.#slotted.length && now.every((node, index) => node === this.#slotted[index]);
    if (same) return;
    this.#slotted = now;
    void this.crossFade();
  };

  /** Reads `--_glass-card-radius` of the host in px. */
  #readRadius(): number {
    const value = parseFloat(getComputedStyle(this).getPropertyValue('--_glass-card-radius'));
    return Number.isFinite(value) ? value : FALLBACK_RADIUS;
  }
}
