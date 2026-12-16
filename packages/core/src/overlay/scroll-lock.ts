/**
 * Ref-counted scroll lock of the page root (G15b). Internal: the modal layer is the only caller.
 *
 * `showModal()` blocks input to the page but does not stop it from scrolling (wheel, touch, keys over the backdrop).
 * The lock sets `overflow: hidden` and `overscroll-behavior: none` on `document.documentElement`. When the root has a
 * classic vertical scrollbar, `scrollbar-gutter: stable` keeps its space, so nothing shifts (the gutter follows the
 * scrollbar side, also in RTL). There is no `position: fixed`, so the scroll position and sticky elements stay.
 *
 * The inline values the app had are saved on the first lock and put back exactly on the last release.
 * Nothing runs at import (D: Q24): the first call touches the document.
 */

/** The root properties the lock sets. */
const PROPERTIES = ['overflow', 'overscroll-behavior', 'scrollbar-gutter'] as const;

/** An inline value of the root: the value and its priority (`important` or an empty string). */
interface SavedValue {
  readonly value: string;
  readonly priority: string;
}

/** Number of locks that are held now. */
let held = 0;

/** The inline values from before the first lock. `null` while nothing is locked. */
let saved: Map<string, SavedValue> | null = null;

/**
 * Locks the page scroll. Returns the release function, which does nothing when it is called again. The page stays
 * locked until every lock is released.
 */
export function lockScroll(): () => void {
  const root = document.documentElement;
  if (held === 0) {
    saved = new Map(PROPERTIES.map((name) => [name, { value: root.style.getPropertyValue(name), priority: root.style.getPropertyPriority(name) }]));
    // Measured before `overflow: hidden` takes the scrollbar away. An overlay scrollbar has no width, so no gutter.
    const hasScrollbar = window.innerWidth > root.clientWidth;
    root.style.setProperty('overflow', 'hidden');
    root.style.setProperty('overscroll-behavior', 'none');
    if (hasScrollbar) root.style.setProperty('scrollbar-gutter', 'stable');
  }
  held++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    held--;
    if (held > 0 || !saved) return;
    for (const [name, { value, priority }] of saved) {
      if (value === '') root.style.removeProperty(name);
      else root.style.setProperty(name, value, priority);
    }
    saved = null;
  };
}

/** Whether the page is locked now. */
export function isScrollLocked(): boolean {
  return held > 0;
}
