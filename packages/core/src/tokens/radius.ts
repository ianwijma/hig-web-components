/**
 * The radius names besides `capsule`: by use (`control` ... `alert`) and by size (`small`, `medium`, `large`), D: G24a-d.
 * Each is `--glass-radius-<name>`. Shared by `glass-surface` and `glass-image`, so both take the same names.
 */
export const RADIUS_NAMES = ['control', 'field', 'menu', 'popover', 'sheet', 'alert', 'small', 'medium', 'large'] as const;

/** A radius name besides `capsule`. */
export type GlassRadiusName = (typeof RADIUS_NAMES)[number];

/** What a `radius` attribute value means. `none` is unset (the caller picks its own default). */
export type ParsedRadius =
  | { kind: 'none' }
  | { kind: 'capsule' }
  | { kind: 'name'; name: GlassRadiusName }
  | { kind: 'px'; px: number }
  | { kind: 'invalid'; raw: string };

/** Reads a `radius` value: a name, a number in px (as a number or a numeric string), `capsule`, or nothing. */
export function parseRadius(value: unknown): ParsedRadius {
  const raw = value === null || value === undefined ? undefined : String(value).trim();
  if (raw === undefined || raw === '') return { kind: 'none' };
  if (raw === 'capsule') return { kind: 'capsule' };
  if ((RADIUS_NAMES as readonly string[]).includes(raw)) return { kind: 'name', name: raw as GlassRadiusName };
  const px = Number(raw);
  if (!Number.isFinite(px) || px < 0) return { kind: 'invalid', raw };
  return { kind: 'px', px };
}
