/**
 * Sheet detents (S11): the heights a sheet rests at, as pure functions. No DOM. Importing this file does nothing
 * (D: Q24). The sheet, the form sheet and the full-screen cover reuse them.
 *
 * Syntax (Q6): a space separated list of `medium`, `large`, `N%` (of the available height) and `Npx`, for example
 * `medium large 40% 320px`. The string itself is the id of a detent (it is what an event reports).
 *
 * - `large` fills the available height except the top gap (`largeTop`, the safe area or at least 10 px).
 * - `medium` is `0.5252` of the available height (kit 459 of 874). In a compact height (landscape phone) it is as
 *   tall as `large` (UIKit: medium is not active there).
 * - Positions and velocities are heights: a drag up makes the sheet taller, so an upward finger velocity is positive.
 */
import { DEFAULT_COMMIT_VELOCITY, project } from '../gestures/thresholds';

/** The fraction of the available height that `medium` takes (kit 459 of 874). The same value as `--glass-size-sheet-detent-medium`. */
export const MEDIUM_DETENT_FRACTION = 0.5252;

/** One parsed detent. */
export interface Detent {
  /** The string the app wrote, trimmed and in lower case (`medium`, `40%`, `320px`). */
  readonly id: string;
  readonly kind: 'medium' | 'large' | 'percent' | 'px';
  /** The number of `percent` (0 to 100) and `px`; 0 for the keywords. */
  readonly value: number;
}

/** The result of {@link parseDetents}. */
export interface ParsedDetents {
  /** Valid detents in the order given, without duplicates. `large` alone when the list is empty or has no valid entry. */
  readonly detents: readonly Detent[];
  /** Entries that are not valid, as written, for a dev warning. */
  readonly invalid: readonly string[];
}

/** The detent of an empty list (UIKit default). */
const LARGE: Detent = Object.freeze({ id: 'large', kind: 'large', value: 0 });

const NUMBER_UNIT = /^(\d+(?:\.\d+)?|\.\d+)(%|px)$/;

/**
 * Parses a detent list: a string split on white space, or an array of strings. An entry that is not `medium`, `large`,
 * `N%` (above 0, up to 100) or `Npx` (above 0) is dropped and reported in `invalid`. Two entries with the same id are
 * one detent. An empty list is `large` (UIKit default).
 *
 * @param list - The attribute value, or the array.
 */
export function parseDetents(list: string | readonly string[] | null | undefined): ParsedDetents {
  const entries = typeof list === 'string' ? list.split(/\s+/) : [...(list ?? [])].flatMap((entry) => String(entry).split(/\s+/));
  const detents: Detent[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();
  for (const raw of entries) {
    const id = raw.trim().toLowerCase();
    if (id === '') continue;
    const detent = parseOne(id);
    if (!detent) {
      invalid.push(raw.trim());
      continue;
    }
    // `40%` and `40.0%` are one detent.
    const key = `${detent.kind}:${detent.value}`;
    if (seen.has(key)) continue;
    seen.add(key);
    detents.push(detent);
  }
  return { detents: detents.length > 0 ? detents : [LARGE], invalid };
}

function parseOne(id: string): Detent | null {
  if (id === 'medium' || id === 'large') return { id, kind: id, value: 0 };
  const match = NUMBER_UNIT.exec(id);
  if (!match) return null;
  const value = Number(match[1]);
  const unit = match[2];
  if (!(value > 0)) return null;
  if (unit === '%') return value <= 100 ? { id, kind: 'percent', value } : null;
  return { id, kind: 'px', value };
}

/** A detent with its height. */
export interface ResolvedDetent {
  /** The id of the detent (the first one of equal height, in the order given). */
  readonly id: string;
  /** Height in px. */
  readonly height: number;
  /** Ids of detents of the same height that were merged into this one (`medium` in a compact height), so a lookup by name still works. */
  readonly aliases: readonly string[];
}

/** Inputs of {@link resolveDetentHeights} that follow the tokens. */
export interface DetentLayout {
  /** The gap above the sheet at `large`, px (`--glass-space-sheet-large-top`). Default 0. */
  readonly largeTop?: number;
  /** The fraction of `medium`. Default {@link MEDIUM_DETENT_FRACTION}. */
  readonly mediumFraction?: number;
}

/**
 * Heights of the detents, smallest first. Equal heights are one detent (the first in the list stays, the others are
 * its `aliases`). A height never exceeds `large`, and is never below 0.
 *
 * @param detents - From {@link parseDetents}.
 * @param available - The height the sheet can use, px (the viewport height).
 * @param verticalCompact - The window is short (vertical size class compact): `medium` is as tall as `large`.
 * @param layout - The top gap and the medium fraction.
 */
export function resolveDetentHeights(
  detents: readonly Detent[],
  available: number,
  verticalCompact: boolean,
  layout: DetentLayout = {},
): ResolvedDetent[] {
  const space = Math.max(0, available);
  const large = Math.max(0, space - Math.max(0, layout.largeTop ?? 0));
  const medium = verticalCompact ? large : space * (layout.mediumFraction ?? MEDIUM_DETENT_FRACTION);
  const height = (detent: Detent): number => {
    switch (detent.kind) {
      case 'large':
        return large;
      case 'medium':
        return Math.min(large, medium);
      case 'percent':
        return Math.min(large, (space * detent.value) / 100);
      case 'px':
        return Math.min(large, detent.value);
    }
  };
  // A stable sort keeps the order given for equal heights, so the first of them stays.
  const sorted = detents.map((detent) => ({ id: detent.id, height: height(detent) })).sort((a, b) => a.height - b.height);
  const resolved: Array<{ id: string; height: number; aliases: string[] }> = [];
  for (const entry of sorted) {
    const last = resolved.at(-1);
    if (last && Math.abs(last.height - entry.height) < 0.5) last.aliases.push(entry.id);
    else resolved.push({ ...entry, aliases: [] });
  }
  return resolved;
}

/**
 * The detent a release settles at: the one nearest to where the motion would come to rest (`project`).
 *
 * @param position - Height at release, px (below the smallest detent when the sheet was pulled down).
 * @param velocity - Height velocity at release, px/s. Upward (taller) is positive.
 * @param heights - From {@link resolveDetentHeights}, smallest first. Needs at least one.
 * @returns The index into `heights`.
 */
export function pickDetent(position: number, velocity: number, heights: readonly Pick<ResolvedDetent, 'height'>[]): number {
  const target = project(position, velocity);
  let best = 0;
  for (let index = 1; index < heights.length; index++) {
    if (Math.abs(heights[index]!.height - target) < Math.abs(heights[best]!.height - target)) best = index;
  }
  return best;
}

/** Tunable limits of {@link shouldDismiss}. */
export interface DismissOptions {
  /** Release velocity, px/s downward, that dismisses from below the smallest detent. Default `DEFAULT_COMMIT_VELOCITY` (300). */
  readonly velocity?: number;
  /** The part of the smallest detent that the projected rest position must be below it. Default 0.5 (half). */
  readonly fraction?: number;
}

/**
 * Whether a release dismisses the sheet (S4). Two ways, both only when the sheet is pulled below its smallest detent:
 * the motion would come to rest more than half of the smallest height below it, or the release is downward and
 * faster than the commit velocity. At or above the smallest detent a sheet never dismisses.
 *
 * @param position - Height at release, px.
 * @param velocity - Height velocity at release, px/s. Downward is negative.
 * @param smallest - Height of the smallest detent, px.
 * @param options - Tunable limits.
 */
export function shouldDismiss(position: number, velocity: number, smallest: number, options: DismissOptions = {}): boolean {
  if (!(position < smallest)) return false;
  const fraction = options.fraction ?? 0.5;
  const rest = project(position, velocity);
  if (rest < smallest * (1 - fraction)) return true;
  return velocity <= -(options.velocity ?? DEFAULT_COMMIT_VELOCITY);
}
