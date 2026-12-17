import type { GlassSurfaceHandle, ResolvedGlassSurfaceParams } from './renderer';
import type { GlassShape } from './shape';

/**
 * The shape code the renderers call (S01). It lives in `shape-render.ts`, which pulls in `shape.ts` and `shape-outline.ts`, and
 * is installed by `installShapeSupport()` (the group element does it). A page that never uses a group never installs it, so a
 * bundler can leave all of that code out. This module holds only the slot and imports no shape code (types only).
 */
export interface ShapeSupport {
  /**
   * Sets the shaped and member modes of a surface (the css clip, the outline, the layer classes), or clears them.
   * `lensOffset` is the distance the lens reaches beyond the layer on every side (the svg renderer's overscan).
   */
  applyShape(surface: GlassSurfaceHandle, params: ResolvedGlassSurfaceParams, lensOffset: number): void;
  /** The signed distance (negative inside) of a merged shape at a point in the surface's local px. */
  shapeField(shape: GlassShape, x: number, y: number): number;
  /** The shadow tokens of the outlines may differ now (a setting, the platform, a theme or the system colour scheme changed): they are read again at the next update. */
  refreshTokens(): void;
}

let support: ShapeSupport | null = null;

/** Installs the shape code (`installShapeSupport()` does), or removes it with `null` (tests). A second call replaces the first. */
export function setShapeSupport(impl: ShapeSupport | null): void {
  support = impl;
}

/** The installed shape code, or `null` when no group was ever used on the page. */
export function getShapeSupport(): ShapeSupport | null {
  return support;
}
