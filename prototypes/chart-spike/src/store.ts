// Shared page state and the two things every panel needs from our core: motion tokens and the spring solver.
// Imported from the real source files of packages/core (nothing copied, nothing added to packages/*).
import { MOTION_TOKENS, type MotionTokenName } from '../../../packages/core/src/tokens/motion';
import { settleTime, type SpringToken } from '../../../packages/core/src/motion/spring';

export { Spring, springValue } from '../../../packages/core/src/motion/spring';
export type { SpringToken } from '../../../packages/core/src/motion/spring';

export interface Settings {
  dark: boolean;
  /** Reduce Motion toggle of the page. The OS setting counts too. */
  reduce: boolean;
  /** Accent as CSS colour, or null for the default (Apple system blue from our tokens). */
  accent: string | null;
}

export const settings: Settings = { dark: false, reduce: false, accent: null };

export interface ChartData {
  bars: { label: string; value: number }[];
  line: { x: number; y: number }[];
}

export const BAR_MAX = 12000;
export const LINE_MIN = 40;
export const LINE_MAX = 100;
const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeData(seed: number): ChartData {
  const r = rng(seed);
  const bars = DAYS.map((label) => ({ label, value: Math.round(2500 + r() * 8500) }));
  let y = 62 + r() * 12;
  const line = Array.from({ length: 30 }, (_, i) => {
    y = Math.min(LINE_MAX - 6, Math.max(LINE_MIN + 6, y + (r() - 0.5) * 14));
    return { x: i + 1, y: Math.round(y) };
  });
  return { bars, line };
}

let seed = 7;
export let data: ChartData = makeData(seed);

type Topic = 'settings' | 'data' | 'replay';
const bus = new EventTarget();

export function on(topic: Topic, fn: () => void): () => void {
  bus.addEventListener(topic, fn);
  return () => bus.removeEventListener(topic, fn);
}

export function randomise(): void {
  seed += 1;
  data = makeData(seed);
  bus.dispatchEvent(new Event('data'));
}

export function replay(): void {
  bus.dispatchEvent(new Event('replay'));
}

export function update(patch: Partial<Settings>): void {
  Object.assign(settings, patch);
  const root = document.documentElement;
  root.style.setProperty('--glass-color-scheme', settings.dark ? 'dark' : 'light');
  root.style.colorScheme = settings.dark ? 'dark' : 'light';
  if (settings.accent) root.style.setProperty('--glass-accent', settings.accent);
  else root.style.removeProperty('--glass-accent');
  bus.dispatchEvent(new Event('settings'));
}

/** Reduce Motion (Q12): the page toggle or the OS setting. */
export function reduceMotion(): boolean {
  return settings.reduce || matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** One of our motion tokens (Q11) by id. */
export function token(id: MotionTokenName): SpringToken {
  const found = MOTION_TOKENS.find((t) => t.id === id);
  if (!found) throw new Error(`Unknown motion token ${id}`);
  return found.spring;
}

/** Seconds until a token has settled; used as duration when a library only takes a duration. */
export function settleSeconds(id: MotionTokenName): number {
  return settleTime(token(id));
}
