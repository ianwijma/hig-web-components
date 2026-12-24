import type { Page } from '@playwright/test';

interface FocusState {
  /** True when the deepest active element is inside `#storybook-root` (shadow-including). */
  inside: boolean;
  description: string;
  /** Stable number of the deepest active element, so a return to the same element can be told. */
  key: number;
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
  if (!active || !inside) return { inside: false, description: '', key: -1 };
  const ids = ((window as unknown as { __focusIds?: { map: WeakMap<Element, number>; next: number } }).__focusIds ??= {
    map: new WeakMap(),
    next: 1,
  });
  if (!ids.map.has(active)) ids.map.set(active, ids.next++);
  const key = ids.map.get(active) as number;
  const label = active.getAttribute('aria-label') ?? (active.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 30);
  const id = active.id ? `#${active.id}` : '';
  const chain = hosts.length > 0 ? `${hosts.join(' > ')} > ` : '';
  return { inside: true, description: `${chain}${active.localName}${id} "${label}"`, key };
}

export interface TabSequenceOptions {
  /** Press Shift+Tab instead of Tab. */
  reverse?: boolean;
  /** Safety stop for a run that never repeats and never leaves. Default 1000. A trap is found earlier, by a repeat. */
  max?: number;
  /** Called after each stop, while that element has focus. */
  onStop?: (page: Page, description: string) => Promise<void>;
}

/**
 * Presses Tab (or Shift+Tab) from the start of the page until focus leaves `#storybook-root`, and
 * returns one description per stop. Throws when focus returns to an element it already visited (a
 * cycle, so a trap), or when `max` presses never leave the root.
 */
export async function tabSequence(page: Page, options: TabSequenceOptions = {}): Promise<string[]> {
  const { reverse = false, max = 1000, onStop } = options;
  const key = reverse ? 'Shift+Tab' : 'Tab';
  const stops: string[] = [];
  const seen = new Set<number>();
  for (let press = 0; press < max; press++) {
    await page.keyboard.press(key);
    const state = await page.evaluate(readFocus);
    if (!state.inside) return stops;
    if (seen.has(state.key)) {
      throw new Error(`Focus trap: ${key} came back to ${state.description}. Stops: ${stops.slice(0, 5).join(', ')}`);
    }
    seen.add(state.key);
    stops.push(state.description);
    await onStop?.(page, state.description);
  }
  throw new Error(`Focus trap: ${max} ${key} presses never left #storybook-root. Stops: ${stops.slice(0, 5).join(', ')}`);
}

/**
 * True when no focus indicator shows: neither the deepest focused element nor any shadow host above it
 * (a ring on the host, `:host(:focus-visible)`) has a visible outline or a box shadow, and no part in the shadow
 * tree of the focused element has a visible outline (a tree item draws its ring on its row), nor has the active cell next to
 * the focused input of a digit entry. An outline that is
 * `none`, zero wide or transparent does not count.
 */
export async function focusIndicatorMissing(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const chain: Element[] = [];
    let active: Element | null = document.activeElement;
    while (active) {
      chain.push(active);
      active = active.shadowRoot?.activeElement ?? null;
    }
    if (chain.length === 0) return true;
    // Computed colours are fully transparent as `rgba(r, g, b, 0)` or `color(... / 0)`.
    const transparent = (colour: string) =>
      colour === 'transparent' || /^rgba\(.*,\s*0(\.0+)?\)$/.test(colour) || /\/\s*0(\.0+)?\)$/.test(colour);
    const outlined = (element: Element) => {
      const style = getComputedStyle(element);
      return style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0 && !transparent(style.outlineColor);
    };
    if (chain.some((element) => outlined(element) || getComputedStyle(element).boxShadow !== 'none')) return false;
    // A digit entry has one native input over all its cells, and draws the ring on the cell the next digit goes to (S26).
    const root = chain.at(-1)?.getRootNode();
    if (root instanceof ShadowRoot && [...root.querySelectorAll('[part~="active-cell"]')].some(outlined)) return false;
    // A focused host may draw the ring on a part of its own shadow tree: a tree item holds the items below it, so its ring goes round its row.
    return![...(chain.at(-1)?.shadowRoot?.querySelectorAll('*') ?? [])].some(outlined);
  });
}
