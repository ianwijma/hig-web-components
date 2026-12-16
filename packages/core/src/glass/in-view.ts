// One shared IntersectionObserver for "is this surface in view": the WebGL renderer and the auto-pick helper both read it,
// so they always agree (the observer clips to scroll containers too, which a viewport comparison cannot know).
// Nothing is built when the module loads; the observer is created on the first `observeInView` and disconnected with the last.

/** How far outside the viewport a surface still counts as in view (a share of the viewport). */
export const IN_VIEW_MARGIN = 0.25;

/** Called with every report of a host: whether it intersects, and the entry (for its rect). Never called without an observer. */
export type InViewCallback = (inView: boolean, entry: IntersectionObserverEntry) => void;

interface Subscription {
  readonly callback: InViewCallback;
  /** Called once after the whole batch of entries was delivered (a renderer reconciles once per batch). */
  readonly afterBatch: (() => void) | undefined;
}

interface HostState {
  /** `undefined` until the observer has reported once. */
  inView: boolean | undefined;
  readonly subscriptions: Set<Subscription>;
}

let observer: IntersectionObserver | undefined;
// Created with the first watched host and dropped with the last one: nothing is built when the module loads.
let hosts: Map<Element, HostState> | undefined;

function deliver(entries: IntersectionObserverEntry[]): void {
  const after = new Set<() => void>();
  for (const entry of entries) {
    const state = hosts?.get(entry.target);
    if (!state) continue;
    state.inView = entry.isIntersecting;
    for (const subscription of [...state.subscriptions]) {
      subscription.callback(entry.isIntersecting, entry);
      if (subscription.afterBatch) after.add(subscription.afterBatch);
    }
  }
  for (const done of after) done();
}

/**
 * Watches `host`. The callback runs on each report of the observer (`root: null`, the viewport plus `IN_VIEW_MARGIN`).
 * Several callers may watch the same host. Returns the function that stops watching; the observer goes with the last host.
 */
export function observeInView(host: Element, callback: InViewCallback, afterBatch?: () => void): () => void {
  const watched = (hosts ??= new Map());
  let state = watched.get(host);
  if (!state) {
    // Without an observer there is no way to know, so every surface counts as in view.
    state = { inView: typeof IntersectionObserver === 'undefined' ? true : undefined, subscriptions: new Set() };
    watched.set(host, state);
    if (typeof IntersectionObserver !== 'undefined') {
      observer ??= new IntersectionObserver(deliver, { root: null, rootMargin: `${IN_VIEW_MARGIN * 100}%` });
      observer.observe(host);
    }
  }
  const subscription: Subscription = { callback, afterBatch };
  state.subscriptions.add(subscription);
  let active = true;
  return () => {
    if (!active) return;
    active = false;
    const current = hosts?.get(host);
    if (!current) return;
    current.subscriptions.delete(subscription);
    if (current.subscriptions.size > 0) return;
    hosts!.delete(host);
    observer?.unobserve(host);
    if (hosts!.size === 0) {
      observer?.disconnect();
      observer = undefined;
      hosts = undefined;
    }
  };
}

/** Whether the observer last reported `host` as in view: `undefined` while it has not reported yet (or nobody watches the host). */
export function getInView(host: Element): boolean | undefined {
  return hosts?.get(host)?.inView;
}

/** Test only (not exported from `index.ts`): whether the observer exists, and how many hosts it watches. */
export function getInViewStats(): { observer: boolean; hosts: number } {
  return { observer: observer !== undefined, hosts: hosts?.size ?? 0 };
}
