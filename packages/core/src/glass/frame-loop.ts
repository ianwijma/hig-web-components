import { isAvailable, markBroken } from './registry';
import type { GlassRenderer } from './renderer';

/**
 * Something that is updated in a frame it asked for. A frame has two phases: every client reads
 * first (layout reads only), then every client writes (no layout reads), so reads and writes never mix.
 */
export interface FrameClient {
  /** Layout reads only: measure, compute params, decide whether an update is due. */
  read(time: number): void;
  /** Calls the renderer's `update`, no layout reads. Returns the renderer it used, or `null` (nothing used, or it failed). */
  write(time: number): GlassRenderer | null;
}

// Created on first use. The loop idles: a frame is scheduled only while a client has asked for one or a renderer waits for a flush.
let wanted: Set<FrameClient> | undefined;
let flush: Set<GlassRenderer> | undefined;
let handle: number | undefined;
let tickListeners: Set<(time: number) => void> | undefined;

/**
 * Calls back at the end of every frame the loop runs (internal, for the auto-pick watchdog). It costs nothing when no one
 * subscribed, and the loop never asks for a frame because of it. Returns a function that unsubscribes.
 */
export function onFrameTick(listener: (time: number) => void): () => void {
  (tickListeners ??= new Set()).add(listener);
  return () => {
    tickListeners?.delete(listener);
  };
}

function tick(time: number): void {
  handle = undefined;
  // Swap the sets, so a client that asks again inside `read` or `write` lands in the next frame.
  const batch = wanted ?? new Set<FrameClient>();
  wanted = undefined;
  const flushed = flush;
  flush = undefined;
  const readable: FrameClient[] = [];
  for (const client of batch) {
    try {
      client.read(time);
      readable.push(client);
    } catch (error) {
      console.error('[glass] A frame client failed.', error);
    }
  }
  const used = new Set<GlassRenderer>(flushed);
  for (const client of readable) {
    try {
      const renderer = client.write(time);
      if (renderer) used.add(renderer);
    } catch (error) {
      console.error('[glass] A frame client failed.', error);
    }
  }
  // A renderer that lost its last surface this frame is in `flushed`, so a batch still gets its last `endFrame`.
  for (const renderer of used) {
    if (!isAvailable(renderer)) continue;
    try {
      renderer.endFrame?.();
    } catch (error) {
      markBroken(renderer, error);
    }
  }
  if (tickListeners) {
    for (const listener of [...tickListeners]) {
      try {
        listener(time);
      } catch (error) {
        console.error('[glass] A frame tick listener failed.', error);
      }
    }
  }
  // A client may have asked again; the function calls keep the compiler from narrowing `wanted` and `flush` to `undefined`.
  // A client that asked again inside `read`, `write` or `endFrame` already scheduled the next frame. A second request
  // would double the ticks every frame.
  if (!scheduled() && (pendingFrameClients() > 0 || pendingFlushes() > 0)) handle = requestAnimationFrame(tick);
}

function scheduled(): boolean {
  return handle !== undefined;
}

/** Asks for one frame. The client's `read` and `write` are called once on the next animation frame. Asking again inside them keeps the loop going. */
export function requestFrame(client: FrameClient): void {
  (wanted ??= new Set()).add(client);
  if (handle === undefined) handle = requestAnimationFrame(tick);
}

/** Asks for one more `endFrame` of a renderer a surface just let go of, so a batched renderer can redraw without it. */
export function requestFlush(renderer: GlassRenderer): void {
  (flush ??= new Set()).add(renderer);
  if (handle === undefined) handle = requestAnimationFrame(tick);
}

/** Takes back a request. The pending animation frame is cancelled when no client wants one and nothing waits for a flush. */
export function cancelFrame(client: FrameClient): void {
  wanted?.delete(client);
  if (pendingFrameClients() === 0 && pendingFlushes() === 0 && handle !== undefined) {
    cancelAnimationFrame(handle);
    handle = undefined;
  }
}

function pendingFlushes(): number {
  return flush?.size ?? 0;
}

/** Test only (not exported from `index.ts`): how many clients wait for the next frame. */
export function pendingFrameClients(): number {
  return wanted?.size ?? 0;
}
