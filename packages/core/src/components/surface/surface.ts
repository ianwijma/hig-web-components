import { html, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassPreferencesController } from '../../a11y/preferences';
import { devWarn } from '../../config/dev';
import type { GlassLevel } from '../../config/settings';
import { resolveSetting } from '../../config/resolve';
import { GlassElement } from '../../glass-element';
import { onDprChange } from '../../glass/dpr';
import { cancelFrame, requestFlush, requestFrame, type FrameClient } from '../../glass/frame-loop';
import {
  findGroup,
  GROUP_ADOPT,
  GROUP_BOX,
  GROUP_CHANGED,
  GROUP_DRAWN,
  GROUP_JOINED,
  GROUP_OPT_OUT,
  GROUP_RELEASE,
  GROUP_SHAPE,
  type GroupBox,
  type GroupHost,
  type GroupMember,
  type GroupMemberInfo,
} from '../../glass/group-link';
import type { GlassShape } from '../../glass/shape';
import { onSurfaceRedraw } from '../../glass/redraw';
import { getShapeSupport } from '../../glass/shape-support';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { chooseRenderer, markBroken, onRendererChange } from '../../glass/registry';
import type {
  GlassRenderer,
  GlassRendererName,
  GlassRendererSetting,
  GlassSurfaceHandle,
  GlassSurfaceParams,
  GlassSurfaceTail,
} from '../../glass/renderer';
import { RADIUS_NAMES, type GlassRadiusName } from '../../tokens/radius';
import { surfaceStyles } from './surface.styles';

const RADIUS_PROPERTY = '--_glass-surface-radius';

/** A named corner radius of `glass-surface`. The names besides `capsule` are shared with `glass-image` (`tokens/radius.ts`). */
export type GlassSurfaceRadiusName = 'capsule' | GlassRadiusName;

/** The `radius` of `glass-surface`: a name, or a number in px (as a number or a numeric string). */
export type GlassSurfaceRadius = GlassSurfaceRadiusName | number | `${number}`;

/**
 * A piece of glass: a rounded surface that draws the glass material behind its content.
 * The renderer (`css`, `svg` or `webgl`) comes from the `renderer` setting. When the wanted
 * renderer is not available, the surface steps down to the next one and ends at `css`.
 * Switching the renderer keeps the host, its children, its attributes and running animations.
 * Reduced transparency and more contrast follow the media queries, `configure()` and the root attributes
 * `<html transparency="reduced">` and `<html contrast="more">`; a valid root attribute wins (D: Q7).
 *
 * @tagname glass-surface
 * @slot - The content that sits on the glass.
 * @csspart layer - The element the renderer draws the glass into. Behind the content.
 * @csspart content - The wrapper of the slotted content.
 * @cssstate grouped - The surface is a member of a `glass-effect-group`: the group draws its glass and outline.
 */
export class GlassSurface extends GlassElement {
  static tagName = 'glass-surface';

  static override styles = surfaceStyles;

  /** Only the press glow animates (D: G24a-a). Morph and enter/exit belong to the component that shows the surface. */
  static motion: MotionMap = { press: { token: 'fade' } };

  /**
   * Runs the press glow. It honours `motion`, `motion-press` and Reduce Motion. Private (`#`), because a public
   * field named `motion` would shadow the `motion` setting for frameworks that set properties (React 19, Vue 3).
   */
  readonly #motion = new MotionController(this);

  /**
   * Corner radius: `capsule` (the default when unset), a name by use (`control`, `field`, `menu`, `popover`,
   * `sheet`, `alert`), a size name (`small`, `medium`, `large`), or a number in px. A name is the token
   * `--glass-radius-<name>`, so it follows the platform (iOS or macOS) and a token overridden in CSS.
   * A radius above half the shorter side is clamped. An invalid value warns and uses `capsule`.
   *
   * The host's own corners follow the token at once. The `svg` and `webgl` renderers need the resolved px
   * and read it again only when the surface updates: after a change of an attribute, property or setting
   * (such as `platform`). A token overridden in CSS later is not noticed until then. The surface does not poll.
   */
  @property()
  accessor radius: GlassSurfaceRadius | null = null;

  /** Tint colour laid over the backdrop: any CSS colour. An invalid colour is ignored. Unset uses the material tint. */
  @property()
  accessor tint: string | null = null;

  /**
   * A name for the look drawn over this surface (a button's `glass-prominent` against `glass`). Inside a `glass-effect-group`
   * only members with the same look merge, so a filled item stays its own shape beside a plain one. Property only.
   */
  @property({ attribute: false })
  accessor groupLook = '';

  /**
   * Renderer set on this surface: `css`, `svg`, `webgl` or `auto`. Unset by default, so the
   * area, global and default levels apply (D: P1). A renderer that is not available steps down
   * to the next one (`webgl`, `svg`, `css`).
   */
  @property({ reflect: true })
  accessor renderer: GlassRendererSetting | null | undefined;

  /**
   * Glass level set on this surface: `frosted`, `thick`, `regular`, `thin` or `clear`. Unset by default,
   * so the area, global and default (`regular`) levels apply (D: G8b-a, G8b-c, P1). Changing it
   * updates the glass in place and keeps children and running animations.
   */
  @property({ attribute: 'glass-level', reflect: true })
  accessor glassLevel: GlassLevel | null | undefined;

  /**
   * The surface is pressed: a soft glow shows at `pressOrigin`. Components such as buttons drive it
   * with `PressController`. `glass-surface` itself does not handle pointer events.
   */
  @property({ type: Boolean, reflect: true })
  accessor pressed = false;

  /**
   * Where the press glow is centred, in px from the surface's top-left corner. `null` is the centre.
   * Set by the component that owns the pointer, together with `pressed`.
   */
  @property({ attribute: false })
  accessor pressOrigin: { x: number; y: number } | null = null;

  /**
   * An element that sits right behind this surface in the page, such as the track behind the thumb of a switch.
   * The `webgl` renderer only sees the declared backdrop, not the live DOM, so it paints this element's background colour
   * (inside its box, with its corners) under the glass. `css` and `svg` already see the element and ignore this.
   * Set by the component that owns the surface; `null` (the default) is nothing.
   */
  @property({ attribute: false })
  accessor under: Element | null = null;

  /**
   * The tail (arrow) of the surface, or `null` (the default) for a plain rounded box. A property only: it is an object.
   * `side` is the physical edge of the surface box the tail sticks out of; `offset` is the px from the left (`top`, `bottom`)
   * or the top (`left`, `right`) edge to the centre of the tail; `width` and `height` are the size of the tail. The box includes
   * the tail strip, so the body is the box minus `height` on `side`; the content is not moved, the host decides its padding.
   * All three renderers draw it. Without a tail the surface renders exactly as before.
   */
  @property({ attribute: false })
  accessor tail: GlassSurfaceTail | null = null;

  #layer: HTMLElement | undefined;
  #handle: GlassSurfaceHandle | undefined;
  #current: GlassRenderer | null = null;
  #dirty = true;
  #lastKey = '';
  /** A radius in px from the attribute, or `null`. */
  #radiusPx: number | null = null;
  /** A radius name (not `capsule`) whose token the host uses, or `null`. */
  #radiusName: string | null = null;
  /** The px of the named radius as the host resolves it. Read from computed style when `#radiusStale`, never per frame. */
  #namedPx: number | null = null;
  #radiusStale = true;
  #tint: string | null = null;
  #unsubscribeRenderers: (() => void) | undefined;
  #resizeObserver: ResizeObserver | undefined;
  /** The border box in CSS px as the resize observer last saw it: fractional, unlike `offsetWidth` and `offsetHeight`. */
  #boxSize: { width: number; height: number } | null = null;
  #schemeQuery: MediaQueryList | undefined;
  /** Reduce Transparency and Increase Contrast. Cached, kept current by the controller, and a change updates the surface. */
  readonly #preferences = new GlassPreferencesController(this);
  #unsubscribeDpr: (() => void) | undefined;
  #unsubscribeRedraw: (() => void) | undefined;
  /** Set by the read phase when an update is due; used by the write phase of the same frame. */
  #due: { rect: DOMRectReadOnly; params: GlassSurfaceParams } | null = null;
  readonly #client: FrameClient = { read: () => this.#read(), write: () => this.#write() };
  readonly #onSchemeChange = (): void => {
    this.#refreshShapeTokens();
    this.#requestFrame();
  };
  /** The surface never joins a group (`GROUP_OPT_OUT`). */
  #optOut = false;
  /** The merged shape this surface draws for its group (`GROUP_SHAPE`), or `null`. */
  #shape: GlassShape | null = null;
  /** The group this surface is a member of, or `null`. */
  #group: GroupHost | null = null;
  /** The group draws the look: this surface forces `css` and draws only the press glow. */
  #grouped = false;
  /** The member values last seen, to tell the group when they change. `null` until the first read after adopting. */
  #memberKey: string | null = null;
  /** The group's view of this surface. A private object, so the surface gets no public member for it. */
  readonly #member: GroupMember = {
    host: this,
    memberInfo: () => this.#memberInfo(),
    setGrouped: (grouped) => this.#setGrouped(grouped),
    hasOwnGlass: () => !this.#grouped && this.#ownDrawn,
  };
  /** The box a group handed over with its shape (`GROUP_BOX`): drawn with from the next read, written to the style in the next write. */
  #pendingBox: GroupBox | null = null;
  /** The shape handed to the renderer in the last write, or `null` (`GROUP_DRAWN`). */
  #drawnShape: GlassShape | null = null;
  /** The last write drew the surface's own glass (no shape, not a member). */
  #ownDrawn = false;

  /** The renderer in use, or `null` when the surface is not connected. */
  get activeRenderer(): GlassRendererName | null {
    return this.#current?.name ?? null;
  }

  /** @internal Set by the component that owns this surface (such as the thumb of a switch): the surface is never a group member. */
  get [GROUP_OPT_OUT](): boolean {
    return this.#optOut;
  }

  set [GROUP_OPT_OUT](value: boolean) {
    if (value === this.#optOut) return;
    this.#optOut = value;
    if (value) this.#leaveGroup();
    else this.#joinGroup();
  }

  /** @internal True while this surface is a member of a group: the auto-pick helper does not count it. */
  get [GROUP_JOINED](): boolean {
    return this.#group !== null;
  }

  /** @internal The merged shape this surface has handed to its renderer, or `null`. A group reads it to know its new glass is drawn. */
  get [GROUP_DRAWN](): GlassShape | null {
    return this.#drawnShape;
  }

  /** @internal Set by a group on its shape surfaces: the merged shape this surface draws. `null` draws the plain rounded rectangle. */
  get [GROUP_SHAPE](): GlassShape | null {
    return this.#shape;
  }

  set [GROUP_SHAPE](shape: GlassShape | null) {
    if (shape === this.#shape) return;
    this.#shape = shape;
    // A surface with a shape never looks for a group.
    if (shape) this.#leaveGroup();
    else this.#joinGroup();
    this.#dirty = true;
    this.#requestFrame();
  }

  set [GROUP_BOX](box: GroupBox) {
    // Handed again before the first one was written: the style still holds the older box, so the rect is derived from that one.
    this.#pendingBox = this.#pendingBox ? { css: box.css, from: this.#pendingBox.from, to: box.to } : box;
    this.#dirty = true;
    this.#requestFrame();
  }

  /** Looks for a group once. Without one nothing is observed and no frame is asked for. */
  #joinGroup(): void {
    if (!this.isConnected || this.#group || this.#optOut || this.#shape) return;
    const found = findGroup(this);
    if (!found) return;
    this.#group = found.group;
    this.#memberKey = null;
    found.group[GROUP_ADOPT](this.#member, found.path);
  }

  #leaveGroup(): void {
    const group = this.#group;
    if (!group) return;
    this.#group = null;
    this.#memberKey = null;
    group[GROUP_RELEASE](this.#member);
    this.#setGrouped(false);
  }

  #setGrouped(grouped: boolean): void {
    if (grouped === this.#grouped) return;
    this.#grouped = grouped;
    this.setCustomState('grouped', grouped);
    // A normal live renderer switch: detach and attach, nothing else is touched.
    this.#sync();
    this.#dirty = true;
    this.#requestFrame();
  }

  #memberInfo(): GroupMemberInfo {
    const { radius, dark, level } = this.#measure();
    return { radius, level, tint: this.#tint, dark, renderer: resolveSetting(this, 'renderer'), look: this.groupLook };
  }

  protected override render(): TemplateResult {
    return html`<div class="layer" part="layer"></div>
      <div class="content" part="content"><slot></slot></div>`;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#unsubscribeRenderers = onRendererChange(() => this.#sync());
    // Created per connection, never at module load. A frame is asked for only when something changed.
    if (typeof ResizeObserver !== 'undefined') {
      this.#resizeObserver = new ResizeObserver((entries) => {
        const box = entries.at(-1)?.borderBoxSize?.[0];
        if (box) {
          // The observer gives logical sizes: a vertical writing mode swaps them.
          const vertical = !getComputedStyle(this).writingMode.startsWith('horizontal');
          this.#boxSize = vertical ? { width: box.blockSize, height: box.inlineSize } : { width: box.inlineSize, height: box.blockSize };
        }
        this.#requestFrame();
      });
      this.#resizeObserver.observe(this);
    }
    this.#schemeQuery = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
    this.#schemeQuery?.addEventListener('change', this.#onSchemeChange);
    this.#unsubscribeDpr = onDprChange(() => this.#requestFrame());
    // Lets the auto-pick bench draw a still page: one forced `update` in the next frame.
    this.#unsubscribeRedraw = onSurfaceRedraw(this, () => {
      this.#dirty = true;
      this.#radiusStale = true;
      this.#requestFrame();
    });
    this.#joinGroup();
  }

  override disconnectedCallback(): void {
    this.#leaveGroup();
    cancelFrame(this.#client);
    this.#resizeObserver?.disconnect();
    this.#resizeObserver = undefined;
    this.#boxSize = null;
    this.#schemeQuery?.removeEventListener('change', this.#onSchemeChange);
    this.#schemeQuery = undefined;
    this.#unsubscribeRenderers?.();
    this.#unsubscribeRenderers = undefined;
    this.#unsubscribeDpr?.();
    this.#unsubscribeDpr = undefined;
    this.#unsubscribeRedraw?.();
    this.#unsubscribeRedraw = undefined;
    this.#detachCurrent();
    this.#lastKey = '';
    super.disconnectedCallback();
  }

  protected override configChanged(): void {
    super.configChanged();
    // The platform can change here, and with it a named radius and the shadow token (the tail draws its own shadow from it).
    this.#radiusStale = true;
    this.#refreshShapeTokens();
    this.#dirty = true;
    this.#sync();
    this.#requestFrame();
  }

  protected override settingAttributeChanged(): void {
    super.settingAttributeChanged();
    // The colour scheme attribute is a CSS setting: it does not go through `configChanged`. A `platform` attribute moves a named radius.
    this.#radiusStale = true;
    this.#refreshShapeTokens();
    this.#dirty = true;
    this.#requestFrame();
  }

  /** A group's shape surface reads the shadow tokens of its outline once: a change of settings, platform, theme or scheme makes it read them again. */
  #refreshShapeTokens(): void {
    if (!this.#shape) return;
    getShapeSupport()?.refreshTokens();
    this.#dirty = true;
  }

  #requestFrame(): void {
    if (this.isConnected) requestFrame(this.#client);
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.syncGlassLevelStates();
    if (changed.has('radius')) this.#parseRadius();
    if (changed.has('tint')) this.#parseTint();
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    // The press glow fades in and out through the motion controller (`motion`, `motion-press`, Reduce Motion).
    // The first update with `pressed` still false has nothing to run.
    if (changed.has('pressed') && (this.pressed || changed.get('pressed') === true)) {
      void this.#motion.run('press', { '--glass-press-glow': this.pressed ? 1 : 0 });
      // The press scale starts now: the group measures again.
      this.#group?.[GROUP_CHANGED](this.#member);
    }
    // A preference change also lands here: the auto-pick helper answers css for Reduce Transparency and Increase Contrast, so it is asked again.
    this.#sync();
    this.#dirty = true;
    this.#radiusStale = true;
    this.#requestFrame();
  }

  #parseRadius(): void {
    this.#radiusStale = true;
    this.#radiusPx = null;
    this.#radiusName = null;
    this.style.removeProperty(RADIUS_PROPERTY);
    const raw = this.radius === null || this.radius === undefined ? undefined : String(this.radius).trim();
    if (raw === undefined || raw === '' || raw === 'capsule') return;
    if ((RADIUS_NAMES as readonly string[]).includes(raw)) {
      // The host's own `border-radius` follows the token, so a platform switch or a CSS override applies live.
      this.#radiusName = raw;
      this.style.setProperty(RADIUS_PROPERTY, `var(--glass-radius-${raw})`);
      return;
    }
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0) {
      devWarn(
        `Invalid radius "${raw}" on <glass-surface>. Use "capsule", ${RADIUS_NAMES.map((name) => `"${name}"`).join(', ')} or a number in px. Using capsule.`,
      );
      return;
    }
    this.#radiusPx = value;
    // glass-allow-value: a px number is part of the public radius API; there is no token for an arbitrary number
    this.style.setProperty(RADIUS_PROPERTY, `${value}px`);
  }

  #parseTint(): void {
    const raw = this.tint?.trim();
    if (!raw) {
      this.#tint = null;
    } else if (CSS.supports('color', raw)) {
      this.#tint = raw;
    } else {
      devWarn(`Invalid tint "${raw}" on <glass-surface>. It is ignored.`);
      this.#tint = null;
    }
  }

  /** Makes sure the layer handle exists once the first render is done. */
  #ensureHandle(): GlassSurfaceHandle | undefined {
    if (this.#handle) return this.#handle;
    const layer = this.renderRoot.querySelector<HTMLElement>('.layer');
    if (!layer) return undefined;
    this.#layer = layer;
    this.#handle = { host: this, layer: this.#layer, state: {}, under: () => this.under };
    return this.#handle;
  }

  /** Detaches the current renderer. Its styles go too, unless `next` uses the same sheet. The loop gets one more `endFrame` for it. */
  #detachCurrent(next?: GlassRenderer): void {
    const handle = this.#handle;
    const old = this.#current;
    this.#current = null;
    this.#due = null;
    this.#drawnShape = null;
    this.#ownDrawn = false;
    if (!handle || !old) return;
    try {
      old.detach(handle);
    } catch (error) {
      console.error('[glass] A renderer failed to detach.', error);
    }
    handle.state = {};
    this.#releaseStyles(old, next);
    requestFlush(old);
  }

  #sync(): void {
    if (!this.isConnected) return;
    const handle = this.#ensureHandle();
    if (!handle) return;
    const next = chooseRenderer(this.#rendererSetting(), this);
    if (next === this.#current) return;
    this.#detachCurrent(next);
    this.#adoptStyles(next);
    this.#current = next;
    try {
      next.attach(handle);
    } catch (error) {
      // Clean up what a half-done attach left behind, so the next renderer starts from an empty layer.
      this.#detachCurrent();
      markBroken(next, error);
      // A broken renderer is skipped now, so this steps down. The built-in css renderer is never skipped.
      if (chooseRenderer(this.#rendererSetting(), this) !== next) this.#sync();
      return;
    }
    this.#dirty = true;
    this.#requestFrame();
  }

  /** The renderer setting in use: a group member always draws its glow with `css`. */
  #rendererSetting(): GlassRendererSetting {
    return this.#grouped ? 'css' : resolveSetting(this, 'renderer');
  }

  #adoptStyles(renderer: GlassRenderer): void {
    const sheet = renderer.styles?.styleSheet;
    if (!sheet) return;
    const root = this.renderRoot as ShadowRoot;
    if (!root.adoptedStyleSheets.includes(sheet)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
  }

  #releaseStyles(old: GlassRenderer, next?: GlassRenderer): void {
    const sheet = old.styles?.styleSheet;
    if (!sheet || sheet === next?.styles?.styleSheet) return;
    const root = this.renderRoot as ShadowRoot;
    if (root.adoptedStyleSheets.includes(sheet)) root.adoptedStyleSheets = root.adoptedStyleSheets.filter((item) => item !== sheet);
  }

  /** Layout reads of the look: the layout size, the clamped radius in px, the colour scheme and the level. */
  #measure(size?: { w: number; h: number }): { width: number; height: number; radius: number; dark: boolean; level: GlassLevel } {
    // The layout box is not scaled by transforms (press scale, scaled ancestors); the rect is. A box that is about to be written is
    // taken from the group (it measured it): the style still holds the old one.
    // `offsetWidth` and `offsetHeight` are rounded (and the rounding depends on the position), so a box of 113.5px could get an
    // outline of 114px and a seam along its edge. The observer's fractional size is used while it agrees with them; right after a
    // resize the observer has not run yet, and the rounded size is the newer one for that frame.
    const fresh = (observed: number | undefined, rounded: number): number =>
      observed !== undefined && Math.abs(observed - rounded) < 1 ? observed : rounded;
    // Only a surface with a tail (a popover) takes the fractional box: its outline has to meet the arrow without a seam. Every
    // other surface keeps the rounded box, so their pictures do not move by a pixel.
    const box = this.tail ? this.#boxSize : null;
    const width = size ? Math.round(size.w) : fresh(box?.width, this.offsetWidth);
    const height = size ? Math.round(size.h) : fresh(box?.height, this.offsetHeight);
    const half = Math.min(width, height) / 2;
    if (this.#radiusName !== null && this.#radiusStale) {
      // The token as the host resolves it now (platform, CSS override). Read again only after a change that can move it, not every frame.
      const resolved = Number.parseFloat(getComputedStyle(this).borderTopLeftRadius);
      this.#namedPx = Number.isFinite(resolved) ? resolved : null;
    }
    this.#radiusStale = false;
    const radius = Math.min(Math.max(this.#radiusPx ?? (this.#radiusName !== null ? this.#namedPx : null) ?? half, 0), half);
    const scheme = resolveSetting(this, 'colorScheme');
    const dark = scheme === 'auto' ? (this.#schemeQuery?.matches ?? false) : scheme === 'dark';
    return { width, height, radius, dark, level: resolveSetting(this, 'glassLevel') };
  }

  /** Tells the group when what it reads from this member changed. The first read after adopting only records the values. */
  #notifyGroup(radius: number, level: GlassLevel, dark: boolean): void {
    const key = `${radius}|${level}|${this.#tint}|${dark}|${resolveSetting(this, 'renderer')}|${this.groupLook}`;
    const previous = this.#memberKey;
    this.#memberKey = key;
    if (previous !== null && previous !== key) this.#group?.[GROUP_CHANGED](this.#member);
  }

  /** Read phase: layout reads only. Decides whether an update is due and keeps what `#write` needs. */
  #read(): void {
    this.#due = null;
    const renderer = this.#current;
    if (!renderer || !this.#handle) return;
    let rect = this.getBoundingClientRect();
    const pending = this.#pendingBox;
    if (pending) {
      // The box of a shape surface changes with its shape. It is written in this frame's write phase (a style write in a read would
      // make every later read of the frame lay out again), so the rect it will have is derived from the old box, which the style
      // still holds, and the new one: scale and position follow the rendered old box, transforms and scroll included.
      const { from, to } = pending;
      const sx = from.w > 0 ? rect.width / from.w || 1 : 1;
      const sy = from.h > 0 ? rect.height / from.h || 1 : 1;
      rect = new DOMRectReadOnly(rect.x + (to.x - from.x) * sx, rect.y + (to.y - from.y) * sy, to.w * sx, to.h * sy);
    }
    const { width, height, radius, dark, level } = this.#measure(pending?.to);
    const dpr = globalThis.devicePixelRatio;
    // Cached by the controller: reading preferences calls `matchMedia`, and a call per frame stalls Firefox.
    const { reducedTransparency, moreContrast } = this.#preferences.value;
    const press = this.pressed ? (this.pressOrigin ?? { x: rect.width / 2, y: rect.height / 2 }) : null;
    const tail = this.tail;
    const params: GlassSurfaceParams = {
      width,
      height,
      radius,
      tint: this.#tint,
      dark,
      dpr,
      level,
      press,
      reducedTransparency,
      moreContrast,
      shape: this.#shape,
      member: this.#grouped,
      // A surface without a tail passes no `tail` key, and its key is unchanged.
      ...(tail ? { tail } : {}),
    };
    if (this.#group) this.#notifyGroup(radius, level, dark);
    const key = `${Math.round(rect.x * 10)}|${Math.round(rect.y * 10)}|${Math.round(rect.width * 10)}|${Math.round(rect.height * 10)}|${width}|${height}|${radius}|${params.tint}|${dark}|${dpr}|${level}|${reducedTransparency}|${moreContrast}|${press ? `${press.x},${press.y}` : ''}${tail ? `|${tail.side},${tail.offset},${tail.width},${tail.height}` : ''}`;
    if (key !== this.#lastKey || this.#dirty || renderer.everyFrame) {
      this.#lastKey = key;
      this.#dirty = false;
      this.#due = { rect, params };
    }
  }

  /** Write phase: calls the renderer, no layout reads. A renderer that throws is marked broken and not handed back. */
  #write(): GlassRenderer | null {
    if (this.#pendingBox) {
      // With the outline drawn below from the same box: both reach the screen in this frame.
      this.style.cssText = this.#pendingBox.css;
      this.#pendingBox = null;
    }
    const renderer = this.#current;
    const handle = this.#handle;
    if (!renderer || !handle) return null;
    const due = this.#due;
    this.#due = null;
    if (due) {
      try {
        renderer.update(handle, due.rect, due.params);
        this.#drawnShape = due.params.shape ?? null;
        this.#ownDrawn = !due.params.member && !due.params.shape;
        // Increase Contrast makes the slotted text bold and label-coloured (styled in surface.styles.ts).
        this.setCustomState('more-contrast', due.params.moreContrast === true);
      } catch (error) {
        markBroken(renderer, error);
        return null;
      }
    }
    // A renderer that animates on its own keeps asking. A still one costs no frames.
    if (renderer.everyFrame) requestFrame(this.#client);
    return renderer;
  }
}
