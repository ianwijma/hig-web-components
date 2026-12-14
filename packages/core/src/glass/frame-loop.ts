import { markBroken } from './registry';
import type { GlassRenderer } from './renderer';

/** Something that is updated once per frame. It returns the renderer it used, or `null`. */
export interface FrameClient {
  frame(time: number): GlassRenderer | null;
}

// Created on first use. The loop runs only while there is a client.
let clients: Set<FrameClient> | undefined;
let handle: number | undefined;
let previous: Set<GlassRenderer> | undefined;

function tick(time: number): void {
  handle = undefined;
  const used = new Set<GlassRenderer>();
  for (const client of [...(clients ?? [])]) {
    try {
      const renderer = client.frame(time);
      if (renderer) used.add(renderer);
    } catch (error) {
      console.error('[glass] A frame client failed.', error);
    }
  }
  for (const renderer of new Set([...used, ...(previous ?? [])])) {
    try {
      renderer.endFrame?.();
    } catch (error) {
      markBroken(renderer, error);
    }
  }
  previous = used;
  if (clients && clients.size > 0) handle = requestAnimationFrame(tick);
}

/** Adds a client. The first one starts the shared loop. */
export function addFrameClient(client: FrameClient): void {
  (clients ??= new Set()).add(client);
  if (handle === undefined) handle = requestAnimationFrame(tick);
}

/** Removes a client. The loop stops when none is left. */
export function removeFrameClient(client: FrameClient): void {
  clients?.delete(client);
  if (clients && clients.size === 0 && handle !== undefined) {
    cancelAnimationFrame(handle);
    handle = undefined;
    previous = undefined;
  }
}
