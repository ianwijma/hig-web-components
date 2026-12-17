import type { CSSResult } from 'lit';
import { DEFAULT_GLASS_LEVEL, type GlassLevel } from '../config/settings';
import type { GlassShape } from './shape';

/** A glass renderer by name. */
export type GlassRendererName = 'css' | 'svg' | 'webgl';

/** The `renderer` setting: a name, or `auto` to let the picker choose. */
export type GlassRendererSetting = GlassRendererName | 'auto';

/** What a renderer draws into. One per surface; renderers never read attributes. */
export interface GlassSurfaceHandle {
  /** The surface element. */
  readonly host: HTMLElement;
  /** The element the renderer draws into (inside the shadow root). */
  readonly layer: HTMLElement;
  /**
   * The element that sits right behind the surface and that WebGL cannot see (it only sees the declared backdrop), or `null`.
   * The WebGL renderer paints its background colour, in its box and with its corners, under the glass. `css` and `svg` read
   * the DOM themselves and ignore it. Read again every frame while the surface is drawn with WebGL.
   */
  readonly under?: () => Element | null;
  /** Private storage of the renderer. Reset when the renderer changes. */
  state: Record<string, unknown>;
}

/**
 * The tail of a surface: the arrow of a popover. The surface box includes the tail strip, so the body is the box minus
 * `height` on `side`. `side` is physical (not start or end). All numbers are CSS px.
 */
export interface GlassSurfaceTail {
  /** The edge of the box the tail sticks out of. */
  readonly side: 'top' | 'right' | 'bottom' | 'left';
  /** From the left edge (`top`, `bottom`) or the top edge (`left`, `right`) of the box to the centre of the tail. Clamped so the tail clears the corners. */
  readonly offset: number;
  /** Width of the tail at its base, along the edge. */
  readonly width: number;
  /** How far the tail sticks out of the body. */
  readonly height: number;
}

/** Computed by the surface. */
export interface GlassSurfaceParams {
  /** The surface's own layout width in CSS px (`offsetWidth`). Not affected by transforms, unlike the on-screen `rect`. */
  readonly width: number;
  /** The surface's own layout height in CSS px (`offsetHeight`). Not affected by transforms, unlike the on-screen `rect`. */
  readonly height: number;
  /** Glass level (D: G8b-a): sets blur, tint and dim. Default: `DEFAULT_GLASS_LEVEL`. */
  readonly level?: GlassLevel;
  /** Press glow origin in px from the surface's top-left, or `null` (the default) when not pressed. */
  readonly press?: { readonly x: number; readonly y: number } | null;
  /** Reduce Transparency is on: near-solid frost, no dim. Default: `false`. */
  readonly reducedTransparency?: boolean;
  /** Increase Contrast is on: stronger tint, 2px border, no rim or shadow, bold text. Default: `false`. */
  readonly moreContrast?: boolean;
  /** Corner radius in px, already clamped to half the shorter layout side. */
  readonly radius: number;
  /** Valid CSS tint colour, or `null` for the material tint. */
  readonly tint: string | null;
  /** True when the surface is in the dark colour scheme (the `colorScheme` setting, `auto` follows the system). */
  readonly dark: boolean;
  /** `devicePixelRatio` at update time. */
  readonly dpr: number;
  /** A merged shape drawn instead of the rounded rect (`radius` is ignored then). Default: `null`. */
  readonly shape?: GlassShape | null;
  /** The surface is a member of a `glass-effect-group`: it draws only its press glow, the group draws the glass. Default: `false`. */
  readonly member?: boolean;
  /** The tail (arrow) of the surface, or `null` (the default) for a plain rounded box. A surface without a tail renders exactly as before. */
  readonly tail?: GlassSurfaceTail | null;
}

/** {@link GlassSurfaceParams} with the optional fields filled in. The one place the defaults live. */
export type ResolvedGlassSurfaceParams = Required<GlassSurfaceParams>;

/** Fills the optional fields of `params` with their defaults. */
export function resolveSurfaceParams(params: GlassSurfaceParams): ResolvedGlassSurfaceParams {
  return {
    ...params,
    level: params.level ?? DEFAULT_GLASS_LEVEL,
    press: params.press ?? null,
    reducedTransparency: params.reducedTransparency ?? false,
    moreContrast: params.moreContrast ?? false,
    shape: params.shape ?? null,
    member: params.member ?? false,
    tail: params.tail ?? null,
  };
}

/** Most rects a shape can hold on the WebGL renderer (uniform array size). Here, so the renderer imports no shape code. */
export const MAX_SHAPE_RECTS = 32;

/** A way to draw glass. */
export interface GlassRenderer {
  readonly name: GlassRendererName;
  /** Adopted into the surface's shadow root on attach. */
  readonly styles?: CSSResult;
  /** `false` = not available in this browser. Called once per renderer object. */
  probe?(): boolean;
  attach(surface: GlassSurfaceHandle): void;
  update(surface: GlassSurfaceHandle, rect: DOMRectReadOnly, params: GlassSurfaceParams): void;
  detach(surface: GlassSurfaceHandle): void;
  /** Update every frame, not only on change. */
  everyFrame?: boolean;
  /** Called once per frame after all surfaces (WebGL batch). */
  endFrame?(): void;
}

/** Picks a renderer for a surface when the setting is `auto`. */
export type GlassAutoPicker = (host: Element) => GlassRendererName;
