// Test-only renderers. Never part of the library. Bundled by fixture.ts.
import type {
  GlassRenderer,
  GlassRendererName,
  GlassSurfaceHandle,
  GlassSurfaceParams,
} from '../../packages/core/src/glass/renderer';

/** What a fake renderer was asked to do. */
export interface FakeCalls {
  attach: HTMLElement[];
  update: number;
  detach: HTMLElement[];
  lastParams: GlassSurfaceParams | null;
  lastRect: { width: number; height: number } | null;
  /** Last params per host id. */
  byHost: Record<string, GlassSurfaceParams>;
}

export interface FakeRenderer extends GlassRenderer {
  readonly calls: FakeCalls;
}

/** A renderer that records its calls and draws an outline into the layer. */
export function createFakeRenderer(name: GlassRendererName = 'svg', everyFrame = false): FakeRenderer {
  const calls: FakeCalls = { attach: [], update: 0, detach: [], lastParams: null, lastRect: null, byHost: {} };
  return {
    name,
    calls,
    everyFrame,
    attach(surface: GlassSurfaceHandle) {
      calls.attach.push(surface.host);
      const outline = document.createElement('div');
      outline.className = `fake-${name}`;
      outline.style.cssText = 'position:absolute;inset:0;border:2px solid red;border-radius:inherit';
      surface.layer.append(outline);
      surface.state.outline = outline;
    },
    update(surface, rect, params) {
      calls.update++;
      calls.byHost[surface.host.id] = params;
      calls.lastParams = params;
      calls.lastRect = { width: rect.width, height: rect.height };
    },
    detach(surface: GlassSurfaceHandle) {
      calls.detach.push(surface.host);
      (surface.state.outline as HTMLElement | undefined)?.remove();
      surface.state = {};
    },
  };
}

/** A renderer whose `attach` throws. */
export function createThrowingRenderer(name: GlassRendererName = 'svg'): GlassRenderer {
  return {
    name,
    attach() {
      throw new Error('attach failed on purpose');
    },
    update() {},
    detach() {},
  };
}
