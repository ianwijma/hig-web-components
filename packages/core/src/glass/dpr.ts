// Created on first use: nothing runs at load time. One media query watches the pixel ratio for every surface.
let subscribers: Set<() => void> | undefined;
let query: MediaQueryList | undefined;

function arm(): void {
  // A `resolution` query matches one exact value, so it is built again from the new ratio after every change.
  query = globalThis.matchMedia?.(`(resolution: ${globalThis.devicePixelRatio}dppx)`);
  query?.addEventListener('change', onChange);
}

function disarm(): void {
  query?.removeEventListener('change', onChange);
  query = undefined;
}

function onChange(): void {
  disarm();
  if (!subscribers || subscribers.size === 0) return;
  arm();
  for (const callback of [...subscribers]) callback();
}

/** Calls back when `devicePixelRatio` changes (zoom, moving the window to another screen). Returns a function that unsubscribes. */
export function onDprChange(callback: () => void): () => void {
  (subscribers ??= new Set()).add(callback);
  if (!query) arm();
  return () => {
    subscribers?.delete(callback);
    if (subscribers?.size === 0) disarm();
  };
}

/** Test only (not exported from `index.ts`): how many pixel ratio subscribers there are. */
export function dprSubscriberCount(): number {
  return subscribers?.size ?? 0;
}
