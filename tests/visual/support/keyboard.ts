import type { Page } from '@playwright/test';

interface FocusState {
  /** True when the deepest active element is inside `#storybook-root` (shadow-including). */
  inside: boolean;
  description: string;
}

/** Looks at the deepest active element, walking through every `shadowRoot.activeElement`. */
function readFocus(): FocusState {
  let active: Element | null = document.activeElement;
  const hosts: string[] = [];
  while (active?.shadowRoot?.activeElement) {
    hosts.push(active.localName);
    active = active.shadowRoot.activeElement;
  }
  const root = document.querySelector('#storybook-root');
  let inside = false;
  for (let node: Node | null = active; node; node = node.parentNode ?? (node as ShadowRoot).host ?? null) {
    if (node === root) {
      inside = true;
      break;
    }
  }
  if (!active || !inside) return { inside: false, description: '' };
  const label = active.getAttribute('aria-label') ?? (active.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 30);
  const id = active.id ? `#${active.id}` : '';
  const chain = hosts.length > 0 ? `${hosts.join(' > ')} > ` : '';
  return { inside: true, description: `${chain}${active.localName}${id} "${label}"` };
}

export interface TabSequenceOptions {
  /** Press Shift+Tab instead of Tab. */
  reverse?: boolean;
  /** Most key presses before the run is called a focus trap. Default 50. */
  max?: number;
  /** Called after each stop, while that element has focus. */
  onStop?: (page: Page, description: string) => Promise<void>;
}

/**
 * Presses Tab (or Shift+Tab) from the start of the page until focus leaves `#storybook-root`, and
 * returns one description per stop. Throws when `max` presses still end up inside the root (a trap).
 */
export async function tabSequence(page: Page, options: TabSequenceOptions = {}): Promise<string[]> {
  const { reverse = false, max = 50, onStop } = options;
  const key = reverse ? 'Shift+Tab' : 'Tab';
  const stops: string[] = [];
  for (let press = 0; press < max; press++) {
    await page.keyboard.press(key);
    const state = await page.evaluate(readFocus);
    if (!state.inside) return stops;
    stops.push(state.description);
    await onStop?.(page, state.description);
  }
  throw new Error(`Focus trap: ${max} ${key} presses never left #storybook-root. Stops: ${stops.slice(0, 5).join(', ')}`);
}

/**
 * True when the focused (deepest) element shows no focus indicator: no outline and no box shadow.
 */
export async function focusIndicatorMissing(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    let active: Element | null = document.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    if (!active) return true;
    const style = getComputedStyle(active);
    const noOutline = style.outlineStyle === 'none' || parseFloat(style.outlineWidth) === 0;
    return noOutline && style.boxShadow === 'none';
  });
}
