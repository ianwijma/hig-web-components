import type { GlassControlSize, GlassPlatformSetting } from '../glass-element';
import { LONG_PRESS_DELAY_MS, LONG_PRESS_MOVE_TOLERANCE_PX } from '../interaction/long-press';
import { flatTreeParent } from './tree';

// Placeholders. Each one is a one-line change when the open question is decided.

/** Glass levels, from frosted (not see-through) to clear (D: G8b-a). */
export const GLASS_LEVELS = ['frosted', 'thick', 'regular', 'thin', 'clear'] as const;

/** One glass level. */
export type GlassLevel = (typeof GLASS_LEVELS)[number];

/** Default glass level (D: G8b-c). */
export const DEFAULT_GLASS_LEVEL = 'regular';

/** Values of the `transparency` setting (D: Q7). */
export const TRANSPARENCY_VALUES = ['auto', 'reduced', 'full'] as const;

/** Values of the `contrast` setting (D: Q7). */
export const CONTRAST_VALUES = ['auto', 'more'] as const;

/** Values of the `keyStyle` setting (D: S03-f): glyphs like Apple, words like a PC, or follow the device. */
export const KEY_STYLE_VALUES = ['auto', 'apple', 'pc'] as const;

/**
 * Names of the keys whose spoken or written name `keyNames` can replace (D: S03-h). Lower case, the same words as the
 * `keys` tokens of `glass-kbd`. Letters, digits, other characters and `f1` to `f19` have no name: they read as themselves.
 */
export const GLASS_KEY_NAMES = [
  'command',
  'option',
  'alt',
  'control',
  'shift',
  'fn',
  'win',
  'super',
  'enter',
  'return',
  'escape',
  'tab',
  'backspace',
  'delete',
  'space',
  'up',
  'down',
  'left',
  'right',
  'home',
  'end',
  'pageup',
  'pagedown',
  'plus',
  'comma',
  'period',
  'slash',
  'backslash',
  'semicolon',
  'quote',
  'leftbracket',
  'rightbracket',
  'minus',
  'equals',
  'backtick',
] as const;

/** Name of a key that `keyNames` can replace. */
export type GlassKeyName = (typeof GLASS_KEY_NAMES)[number];

/** Default cap of WebGL surfaces before the silent CSS fallback. */
// Decided in G10-b: the cap counts only surfaces in view.
export const DEFAULT_WEBGL_MAX_SURFACES = 16;

/** Values of the per-key motion settings (`motion-enter` ... `motion-loop`): the map's token, no animation, or a preset (D: P1, A3). */
export const MOTION_OVERRIDE_VALUES = ['auto', 'none', 'smooth', 'snappy', 'bouncy'] as const;

/** Value of a per-key motion setting. */
export type MotionOverride = (typeof MOTION_OVERRIDE_VALUES)[number];

/** Where a setting can be set: `global` only at the app top, `three-levels` also on an area and a component (D: P1, P2). */
export type GlassSettingScope = 'global' | 'three-levels';

/** How a setting reaches components: `css` through a custom property and the cascade, `behaviour` through JS resolution. */
export type GlassSettingChannel = 'css' | 'behaviour';

/** One row of the settings table (A2). */
export interface GlassSettingDefinition<T> {
  /** Where the setting can be set. */
  scope: GlassSettingScope;
  /** How the setting reaches components. */
  channel: GlassSettingChannel;
  /** Kebab-case attribute on a component and on `<glass-config>`. */
  attribute: string;
  /** Built-in default (step 4). */
  default: T;
  /** Parses a JS value or an attribute string. Returns `undefined` when the value is invalid. */
  parse(raw: unknown): T | undefined;
  /** Default that depends on the element (step 4), for example from `lang` and `dir`. */
  defaultFor?(element: Element): T;
  /** CSS channel only: the custom property and the value written to it. */
  css?: { property: string; toCss(value: T): string };
}

/** Value type of every setting. Each member names its A2 meaning. */
export interface GlassSettings {
  /** Glass method: `css`, `svg`, `webgl` or `auto`. */
  renderer: 'css' | 'svg' | 'webgl' | 'auto';
  /** See-through level preset, from frosted to clear. */
  glassLevel: GlassLevel;
  /** Size set and shapes. `auto`: touch is iOS, mouse is macOS. */
  platform: GlassPlatformSetting;
  /** Size step. */
  controlSize: GlassControlSize;
  /** `auto` follows the browser, or force `light` or `dark`. */
  colorScheme: 'auto' | 'light' | 'dark';
  /** `apple-blue`, `browser` (CSS `AccentColor`) or any CSS colour. */
  accent: string;
  /** CSS font-family. `system` is the default stack. */
  font: string;
  /** `scalable` (rem) or `fixed` (Apple pt). */
  textSizing: 'scalable' | 'fixed';
  /** Dynamic Type multiplier. Greater than 0. */
  textScale: number;
  /** `browser` or `ios` (bounce, sides). */
  scrolling: 'browser' | 'ios';
  /** Which width makes a popover a sheet: the `window` or the `container` (its horizontal size class). */
  sheetBy: 'window' | 'container';
  /** `auto` follows `prefers-reduced-motion`, or `full`, `reduced`, `none`. */
  motion: 'auto' | 'full' | 'reduced' | 'none';
  /** Token of the `enter` animation. `auto` uses the component's motion map, `none` jumps. */
  motionEnter: MotionOverride;
  /** Token of the `exit` animation. */
  motionExit: MotionOverride;
  /** Token of the `press` animation. */
  motionPress: MotionOverride;
  /** Token of the `state` animation. */
  motionState: MotionOverride;
  /** Token of the release spring after a `drag`. */
  motionDrag: MotionOverride;
  /** Token of the `scroll` animation. */
  motionScroll: MotionOverride;
  /** Token of the `morph` animation. */
  motionMorph: MotionOverride;
  /** Token of the `loop` animation. */
  motionLoop: MotionOverride;
  /** `auto` (media query), `reduced` (frostier) or `full`. Global only; `<html transparency>` wins over `configure()`. */
  transparency: (typeof TRANSPARENCY_VALUES)[number];
  /** `auto` (media query) or `more`. Global only; `<html contrast>` wins over `configure()`. */
  contrast: (typeof CONTRAST_VALUES)[number];
  /** How the WebGL renderer gets its backdrop. */
  webglBackdrop: 'declared' | 'html-in-canvas' | 'none';
  /** Cap of WebGL surfaces before the silent CSS fallback. Integer, 0 or more. */
  webglMaxSurfaces: number;
  /** Run the bench helper and cache the result. */
  autoPick: boolean;
  /** `browser` or `apple` focus ring. */
  focusRing: 'browser' | 'apple';
  /** `browser` (native menu) or `apple` (long press, preview lift). */
  contextMenu: 'browser' | 'apple';
  /** `browser` native selection menu or `apple` custom. */
  editMenu: 'browser' | 'apple';
  /** `web-share` (OS sheet) or `apple` (library sheet). */
  share: 'web-share' | 'apple';
  /** Sheet drag, back swipe, swipe actions, pull to refresh. */
  gestures: boolean;
  /** Time a pointer is held before it is a long press, in ms (Apple `minimumPressDuration`, 0.5 s). Greater than 0. */
  longPressDuration: number;
  /** How far the pointer may move during a long press, in px (Apple `allowableMovement`, 10 pt). 0 or more. */
  longPressMovement: number;
  /** Use real browser features for system experiences next to the look-alike. */
  systemApis: boolean;
  /** Dim controls when the window loses focus (macOS). */
  windowInactiveDim: boolean;
  /** `navigator.vibrate` on Chromium Android. */
  haptics: boolean;
  /** How `glass-kbd` shows keys: `apple` glyphs (⌘⇧K), `pc` words (Ctrl+Shift+K), or `auto` (follow the device). */
  keyStyle: (typeof KEY_STYLE_VALUES)[number];
  /** Names of keys that replace the built-in English ones. Global only. */
  keyNames: Partial<Record<GlassKeyName, string>>;
  /** BCP 47 language tag for formatting. Attribute `lang`. */
  locale: string;
  /** Text direction. Attribute `dir`. */
  dir: 'ltr' | 'rtl';
}

/** Name of a setting. */
export type GlassSettingName = keyof GlassSettings;

function parseEnum<T extends string>(raw: unknown, values: readonly T[]): T | undefined {
  return typeof raw === 'string' && (values as readonly string[]).includes(raw) ? (raw as T) : undefined;
}

function parseBoolean(raw: unknown): boolean | undefined {
  if (typeof raw === 'boolean') return raw;
  if (raw === '' || raw === 'on' || raw === 'true') return true;
  if (raw === 'off' || raw === 'false') return false;
  return undefined;
}

function parseString(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const value = raw.trim();
  return value === '' ? undefined : value;
}

function parseNumber(raw: unknown): number | undefined {
  if (typeof raw === 'number') return raw;
  if (typeof raw === 'string' && raw.trim() !== '') return Number(raw);
  return undefined;
}

function parseTextScale(raw: unknown): number | undefined {
  const n = parseNumber(raw);
  return n !== undefined && Number.isFinite(n) && n > 0 ? n : undefined;
}

function parsePositive(raw: unknown): number | undefined {
  const n = parseNumber(raw);
  return n !== undefined && Number.isFinite(n) && n > 0 ? n : undefined;
}

function parseNonNegative(raw: unknown): number | undefined {
  const n = parseNumber(raw);
  return n !== undefined && Number.isFinite(n) && n >= 0 ? n : undefined;
}

function parseCount(raw: unknown): number | undefined {
  const n = parseNumber(raw);
  return n !== undefined && Number.isInteger(n) && n >= 0 ? n : undefined;
}

/** A plain object of known key names to non-empty strings. Other keys and values are dropped. Not an object: `undefined`. */
function parseKeyNames(raw: unknown): Partial<Record<GlassKeyName, string>> | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const names: Partial<Record<GlassKeyName, string>> = {};
  for (const key of GLASS_KEY_NAMES) {
    const value = parseString((raw as Record<string, unknown>)[key]);
    if (value !== undefined) names[key] = value;
  }
  return names;
}

/** A BCP 47 tag, or `undefined` when empty or invalid (as `Intl.getCanonicalLocales` sees it), so the next level of the order is used (D: P1). */
function parseLocale(raw: unknown): string | undefined {
  const value = parseString(raw);
  if (value === undefined) return undefined;
  try {
    Intl.getCanonicalLocales(value);
  } catch {
    return undefined;
  }
  return value;
}

/** Nearest valid `lang` on a flat-tree ancestor, else the document, else the browser language. */
function localeFor(element: Element): string {
  for (let node = flatTreeParent(element); node; node = flatTreeParent(node)) {
    const lang = parseLocale((node as Element).getAttribute?.('lang'));
    if (lang) return lang;
  }
  return parseLocale(document.documentElement.lang) ?? navigator.language;
}

/**
 * The default glass level of an element: the static `defaultGlassLevel` of its class when it has a valid one (a popover
 * is `thick`, D: S09-h), else the global default. Step 4 of `resolveSetting`, so an own value, an area and `configure()`
 * all win over it.
 */
function glassLevelFor(element: Element): GlassLevel {
  const level = (element.constructor as { defaultGlassLevel?: unknown }).defaultGlassLevel;
  return parseEnum(level, GLASS_LEVELS) ?? DEFAULT_GLASS_LEVEL;
}

// The CSS property names are G3's carrier contract. G4 may rename them here, in one place.
// The built-in default maps to `initial` (guaranteed-invalid), so the consumer's
// `var(--x, <default>)` fallback applies. G4 owns the fallback values.

/**
 * The one typed settings table (A2). Every other part of the config system reads from it.
 *
 * The native `lang` and `dir` attributes are the component and area level values
 * of `locale` and `dir`.
 */
export const SETTINGS = Object.freeze({
  renderer: {
    scope: 'three-levels',
    channel: 'behaviour',
    attribute: 'renderer',
    default: 'css',
    parse: (raw) => parseEnum(raw, ['css', 'svg', 'webgl', 'auto'] as const),
  },
  glassLevel: {
    scope: 'three-levels',
    channel: 'behaviour',
    attribute: 'glass-level',
    default: DEFAULT_GLASS_LEVEL,
    parse: (raw) => parseEnum(raw, GLASS_LEVELS),
    defaultFor: glassLevelFor,
  },
  platform: {
    scope: 'three-levels',
    channel: 'behaviour',
    attribute: 'platform',
    default: 'auto',
    parse: (raw) => parseEnum(raw, ['auto', 'ios', 'macos'] as const),
  },
  controlSize: {
    scope: 'three-levels',
    channel: 'behaviour',
    attribute: 'control-size',
    default: 'medium',
    parse: (raw) => parseEnum(raw, ['small', 'medium', 'large'] as const),
  },
  colorScheme: {
    scope: 'three-levels',
    channel: 'css',
    attribute: 'color-scheme',
    default: 'auto',
    parse: (raw) => parseEnum(raw, ['auto', 'light', 'dark'] as const),
    css: { property: '--glass-color-scheme', toCss: (value) => (value === 'auto' ? 'initial' : value) },
  },
  accent: {
    scope: 'three-levels',
    channel: 'css',
    attribute: 'accent',
    default: 'apple-blue',
    parse: parseString,
    css: {
      property: '--glass-accent',
      toCss: (value) => (value === 'apple-blue' ? 'initial' : value === 'browser' ? 'AccentColor' : value),
    },
  },
  font: {
    scope: 'global',
    channel: 'css',
    attribute: 'font',
    default: 'system',
    parse: parseString,
    css: { property: '--glass-font', toCss: (value) => (value === 'system' ? 'initial' : value) },
  },
  textSizing: {
    scope: 'global',
    channel: 'css',
    attribute: 'text-sizing',
    default: 'scalable',
    parse: (raw) => parseEnum(raw, ['scalable', 'fixed'] as const),
    css: { property: '--glass-text-unit', toCss: (value) => (value === 'scalable' ? 'initial' : '1px') },
  },
  textScale: {
    scope: 'global',
    channel: 'css',
    attribute: 'text-scale',
    default: 1,
    parse: parseTextScale,
    css: { property: '--glass-text-scale', toCss: (value) => (value === 1 ? 'initial' : String(value)) },
  },
  scrolling: {
    scope: 'three-levels',
    channel: 'behaviour',
    attribute: 'scrolling',
    default: 'browser',
    parse: (raw) => parseEnum(raw, ['browser', 'ios'] as const),
  },
  sheetBy: {
    scope: 'three-levels',
    channel: 'behaviour',
    attribute: 'sheet-by',
    default: 'window',
    parse: (raw) => parseEnum(raw, ['window', 'container'] as const),
  },
  motion: {
    scope: 'three-levels',
    channel: 'behaviour',
    attribute: 'motion',
    default: 'auto',
    parse: (raw) => parseEnum(raw, ['auto', 'full', 'reduced', 'none'] as const),
  },
  motionEnter: {
    scope: 'three-levels',
    channel: 'behaviour',
    attribute: 'motion-enter',
    default: 'auto',
    parse: (raw) => parseEnum(raw, MOTION_OVERRIDE_VALUES),
  },
  motionExit: {
    scope: 'three-levels',
    channel: 'behaviour',
    attribute: 'motion-exit',
    default: 'auto',
    parse: (raw) => parseEnum(raw, MOTION_OVERRIDE_VALUES),
  },
  motionPress: {
    scope: 'three-levels',
    channel: 'behaviour',
    attribute: 'motion-press',
    default: 'auto',
    parse: (raw) => parseEnum(raw, MOTION_OVERRIDE_VALUES),
  },
  motionState: {
    scope: 'three-levels',
    channel: 'behaviour',
    attribute: 'motion-state',
    default: 'auto',
    parse: (raw) => parseEnum(raw, MOTION_OVERRIDE_VALUES),
  },
  motionDrag: {
    scope: 'three-levels',
    channel: 'behaviour',
    attribute: 'motion-drag',
    default: 'auto',
    parse: (raw) => parseEnum(raw, MOTION_OVERRIDE_VALUES),
  },
  motionScroll: {
    scope: 'three-levels',
    channel: 'behaviour',
    attribute: 'motion-scroll',
    default: 'auto',
    parse: (raw) => parseEnum(raw, MOTION_OVERRIDE_VALUES),
  },
  motionMorph: {
    scope: 'three-levels',
    channel: 'behaviour',
    attribute: 'motion-morph',
    default: 'auto',
    parse: (raw) => parseEnum(raw, MOTION_OVERRIDE_VALUES),
  },
  motionLoop: {
    scope: 'three-levels',
    channel: 'behaviour',
    attribute: 'motion-loop',
    default: 'auto',
    parse: (raw) => parseEnum(raw, MOTION_OVERRIDE_VALUES),
  },
  transparency: {
    scope: 'global',
    channel: 'behaviour',
    attribute: 'transparency',
    default: 'auto',
    parse: (raw) => parseEnum(raw, TRANSPARENCY_VALUES),
  },
  contrast: {
    scope: 'global',
    channel: 'behaviour',
    attribute: 'contrast',
    default: 'auto',
    parse: (raw) => parseEnum(raw, CONTRAST_VALUES),
  },
  webglBackdrop: {
    scope: 'three-levels',
    channel: 'behaviour',
    attribute: 'webgl-backdrop',
    default: 'declared',
    parse: (raw) => parseEnum(raw, ['declared', 'html-in-canvas', 'none'] as const),
  },
  webglMaxSurfaces: {
    scope: 'global',
    channel: 'behaviour',
    attribute: 'webgl-max-surfaces',
    default: DEFAULT_WEBGL_MAX_SURFACES,
    parse: parseCount,
  },
  autoPick: {
    scope: 'global',
    channel: 'behaviour',
    attribute: 'auto-pick',
    default: false,
    parse: parseBoolean,
  },
  focusRing: {
    scope: 'global',
    channel: 'behaviour',
    attribute: 'focus-ring',
    default: 'browser',
    parse: (raw) => parseEnum(raw, ['browser', 'apple'] as const),
  },
  contextMenu: {
    scope: 'three-levels',
    channel: 'behaviour',
    attribute: 'context-menu',
    default: 'browser',
    parse: (raw) => parseEnum(raw, ['browser', 'apple'] as const),
  },
  editMenu: {
    scope: 'global',
    channel: 'behaviour',
    attribute: 'edit-menu',
    default: 'browser',
    parse: (raw) => parseEnum(raw, ['browser', 'apple'] as const),
  },
  share: {
    scope: 'three-levels',
    channel: 'behaviour',
    attribute: 'share',
    default: 'web-share',
    parse: (raw) => parseEnum(raw, ['web-share', 'apple'] as const),
  },
  gestures: {
    scope: 'three-levels',
    channel: 'behaviour',
    attribute: 'gestures',
    default: true,
    parse: parseBoolean,
  },
  longPressDuration: {
    scope: 'three-levels',
    channel: 'behaviour',
    attribute: 'long-press-duration',
    default: LONG_PRESS_DELAY_MS,
    parse: parsePositive,
  },
  longPressMovement: {
    scope: 'three-levels',
    channel: 'behaviour',
    attribute: 'long-press-movement',
    default: LONG_PRESS_MOVE_TOLERANCE_PX,
    parse: parseNonNegative,
  },
  systemApis: {
    scope: 'global',
    channel: 'behaviour',
    attribute: 'system-apis',
    default: true,
    parse: parseBoolean,
  },
  windowInactiveDim: {
    scope: 'global',
    channel: 'behaviour',
    attribute: 'window-inactive-dim',
    default: false,
    parse: parseBoolean,
  },
  haptics: {
    scope: 'global',
    channel: 'behaviour',
    attribute: 'haptics',
    default: false,
    parse: parseBoolean,
  },
  keyStyle: {
    scope: 'three-levels',
    channel: 'behaviour',
    attribute: 'key-style',
    default: 'auto',
    parse: (raw) => parseEnum(raw, KEY_STYLE_VALUES),
  },
  keyNames: {
    scope: 'global',
    channel: 'behaviour',
    attribute: 'key-names',
    default: Object.freeze({}),
    parse: parseKeyNames,
  },
  locale: {
    scope: 'three-levels',
    channel: 'behaviour',
    attribute: 'lang',
    default: '',
    parse: parseLocale,
    defaultFor: localeFor,
  },
  dir: {
    scope: 'three-levels',
    channel: 'behaviour',
    attribute: 'dir',
    default: 'ltr',
    parse: (raw) => parseEnum(raw, ['ltr', 'rtl'] as const),
    defaultFor: (element) => (element.matches(':dir(rtl)') ? 'rtl' : 'ltr'),
  },
}) satisfies { [K in GlassSettingName]: GlassSettingDefinition<GlassSettings[K]> };
