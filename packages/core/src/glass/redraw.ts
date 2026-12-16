// Created on first use: nothing is built when the module loads.
let redraws: WeakMap<Element, () => void> | undefined;
// The connected surfaces (strong references only while connected: a surface that disconnects is dropped at once).
let connected: Set<Element> | undefined;
let connectionListeners: Set<(host: Element, isConnected: boolean) => void> | undefined;

function announce(host: Element, isConnected: boolean): void {
  if (!connectionListeners) return;
  for (const listener of [...connectionListeners]) listener(host, isConnected);
}

/**
 * A surface registers how to force one redraw of itself, on connect (internal, for the auto-pick helper). This also marks it
 * as connected. Returns a function that unregisters it, on disconnect.
 */
export function onSurfaceRedraw(host: Element, redraw: () => void): () => void {
  (redraws ??= new WeakMap()).set(host, redraw);
  (connected ??= new Set()).add(host);
  announce(host, true);
  return () => {
    if (redraws?.get(host) === redraw) redraws.delete(host);
    if (connected?.delete(host)) announce(host, false);
  };
}

/** Asks a surface to run its renderer's `update` in the next frame, even when nothing changed. Does nothing for other elements. */
export function requestRedraw(host: Element): void {
  redraws?.get(host)?.();
}

/** The surfaces that are connected right now (internal). */
export function getConnectedSurfaces(): ReadonlySet<Element> {
  return connected ?? new Set();
}

/** Calls back when a surface connects or disconnects (internal). Returns a function that unsubscribes. */
export function onSurfaceConnection(listener: (host: Element, isConnected: boolean) => void): () => void {
  (connectionListeners ??= new Set()).add(listener);
  return () => {
    connectionListeners?.delete(listener);
  };
}
