/** The browser engine, as far as glass renderers care. */
export type GlassEngine = 'blink' | 'webkit' | 'gecko' | 'other';

let cached: GlassEngine | undefined;

/** `navigator.userAgentData` is not in the TypeScript DOM lib. */
interface NavigatorWithBrands {
  userAgentData?: { brands?: readonly { brand: string }[] };
}

/**
 * The engine of this browser, found on the first call and kept. Nothing runs at module load.
 * Feature signals come first and the user agent string is the last resort. `window.chrome` is not used:
 * other engines and extensions can set it. Every browser on iOS and iPadOS is WebKit.
 */
export function detectEngine(): GlassEngine {
  return (cached ??= compute());
}

function compute(): GlassEngine {
  if (typeof navigator === 'undefined' || typeof document === 'undefined') return 'other';
  const agent = navigator.userAgent;
  // iPadOS asks for the desktop site and calls itself a Mac, but a Mac has no multi-touch screen.
  if (/iPhone|iPad|iPod/.test(agent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'webkit';
  if ('MozAppearance' in document.documentElement.style) return 'gecko';
  const brands = (navigator as unknown as NavigatorWithBrands).userAgentData?.brands;
  if (brands?.some((entry) => entry.brand === 'Chromium')) return 'blink';
  if ('GestureEvent' in window || 'webkitConvertPointFromNodeToPage' in window) return 'webkit';
  if (/Chrom(e|ium)\//.test(agent)) return 'blink';
  if (/AppleWebKit\//.test(agent)) return 'webkit';
  return 'other';
}

/** Test only (not exported from `index.ts`): true once the engine has been detected. */
export function engineDetectedForTest(): boolean {
  return cached !== undefined;
}
