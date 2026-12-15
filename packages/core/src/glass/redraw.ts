// Created on first use: nothing is built when the module loads.
let redraws: WeakMap<Element, () => void> | undefined;

/** A surface registers how to force one redraw of itself (internal, for the auto-pick bench). Returns a function that unregisters it. */
export function onSurfaceRedraw(host: Element, redraw: () => void): () => void {
  (redraws ??= new WeakMap()).set(host, redraw);
  return () => {
    if (redraws?.get(host) === redraw) redraws.delete(host);
  };
}

/** Asks a surface to run its renderer's `update` in the next frame, even when nothing changed. Does nothing for other elements. */
export function requestRedraw(host: Element): void {
  redraws?.get(host)?.();
}
