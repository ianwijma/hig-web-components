// A small copy of the shape of the real settings table: only the keys matter to the checker.
export const SETTINGS = Object.freeze({
  renderer: { attribute: 'renderer' },
  motion: { attribute: 'motion' },
  focusRing: { attribute: 'focus-ring' },
  platform: { attribute: 'platform' },
} as const);
