import { markBroken } from './registry';
import type { GlassRenderer } from './renderer';

/** Something that is updated in a frame it asked for. It returns the renderer it used, or `null`. */
export interface FrameClient {
  frame(time: number): GlassRenderer | null;
}

// Created on first use. The loop idles: a frame is scheduled only while a client has asked for one.
let wanted: Set<FrameClient> | undefined;
let handle: number | undefined;
let previous: Set<GlassRenderer> | undefined;

function tick(time: number): void {
  handle = undefined;
  // Swap the set, so a client that asks again inside `frame` lands in the next frame.
  const batch = wanted ?? new Set<FrameClient>();
  wanted = undefined;
  const used = new Set<GlassRenderer>();
  for (const client of batch) {
    try {
      const renderer = client.frame(time);
      if (renderer) used.add(renderer);
    } catch (error) {
      console.error('[glass] A frame client failed.', error);
    }
  }
  // A renderer used last frame gets one more `endFrame`, so a batch can flush when its last surface left.
  if (used.size > 0 || (previous && previous.size > 0)) {
    for (const renderer of new Set([...used, ...(previous ?? [])])) {
      try {
        renderer.endFrame?.();
      } catch (error) {
        markBroken(renderer, error);
      }
    }
  }
  previous = used;
  // `frame` may have asked again; the function call keeps the compiler from narrowing `wanted` to `undefined`.
  if (pendingFrameClients() > 0) handle = requestAnimationFrame(tick);
}

/** Asks for one frame. The client's `frame` is called once on the next animation frame. Asking again inside `frame` keeps the loop going. */
export function requestFrame(client: FrameClient): void {
  (wanted ??= new Set()).add(client);
  if (handle === undefined) handle = requestAnimationFrame(tick);
}

/** Takes back a request. The pending animation frame is cancelled when no client wants one. */
export function cancelFrame(client: FrameClient): void {
  wanted?.delete(client);
  if (wanted && wanted.size === 0 && handle !== undefined) {
    cancelAnimationFrame(handle);
    handle = undefined;
    previous = undefined;
  }
}

/** Test only (not exported from `index.ts`): how many clients wait for the next frame. */
export function pendingFrameClients(): number {
  return wanted?.size ?? 0;
}
