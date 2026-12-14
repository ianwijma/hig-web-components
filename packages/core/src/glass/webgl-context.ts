/** The one WebGL canvas every WebGL glass surface draws with. It is never in the page. */
export interface SharedGl {
  readonly canvas: HTMLCanvasElement;
  readonly gl: WebGL2RenderingContext;
}

export interface SharedGlHandlers {
  /** The context was lost. Called synchronously from the event, so surfaces can switch to CSS in the same frame. */
  lost(): void;
  /** The context is back. Every GL resource has to be built again. */
  restored(): void;
}

interface Shared extends SharedGl {
  handlers: SharedGlHandlers;
  lost: boolean;
  onLost: (event: Event) => void;
  onRestored: () => void;
}

// Created on the first WebGL surface, never at import.
let shared: Shared | undefined;

/** True when a WebGL 2 context can be made here. Tries once with a throwaway canvas and gives the context back at once. */
export function probeWebgl2(): boolean {
  if (typeof WebGL2RenderingContext === 'undefined' || typeof document === 'undefined') return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/** The shared context, made on first use. `null` when WebGL 2 is not available. */
export function acquireSharedGl(handlers: SharedGlHandlers): SharedGl | null {
  if (shared) {
    shared.handlers = handlers;
    return shared;
  }
  const canvas = document.createElement('canvas');
  let gl: WebGL2RenderingContext | null = null;
  try {
    gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
  } catch {
    gl = null;
  }
  if (!gl) return null;
  const created: Shared = {
    canvas,
    gl,
    handlers,
    lost: gl.isContextLost(),
    onLost: (event) => {
      // Without this the browser never restores the context.
      event.preventDefault();
      created.lost = true;
      created.handlers.lost();
    },
    onRestored: () => {
      created.lost = false;
      created.handlers.restored();
    },
  };
  canvas.addEventListener('webglcontextlost', created.onLost);
  canvas.addEventListener('webglcontextrestored', created.onRestored);
  shared = created;
  return created;
}

/** True between a lost event and the restored event. */
export function isSharedGlLost(): boolean {
  return shared ? shared.lost || shared.gl.isContextLost() : false;
}

/** Lets the context go (the last WebGL surface is gone). The next `acquireSharedGl` makes a new one. */
export function releaseSharedGl(): void {
  const current = shared;
  if (!current) return;
  shared = undefined;
  current.canvas.removeEventListener('webglcontextlost', current.onLost);
  current.canvas.removeEventListener('webglcontextrestored', current.onRestored);
  current.gl.getExtension('WEBGL_lose_context')?.loseContext();
  current.canvas.width = 1;
  current.canvas.height = 1;
}

/** Test only (not exported from `index.ts`): the shared canvas, or `undefined` before the first WebGL surface. */
export function peekSharedGl(): SharedGl | undefined {
  return shared;
}
