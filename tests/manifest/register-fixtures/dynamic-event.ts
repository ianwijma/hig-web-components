// Events whose names are not plain string literals. The manifest may have no name for them, so
// the manifest check must report them and the analyzer plugin must not crash (D: P6, G1-c).
// Used by tests/manifest/manifest.test.ts only. Never imported.
import { GlassElement } from '../../../packages/core/src/glass-element';

const EVENTS = { ready: 'glass-ready' } as const;

/**
 * An element that dispatches events with dynamic names.
 *
 * @tagname glass-dynamic-event
 */
export class GlassDynamicEvent extends GlassElement {
  static tagName = 'glass-dynamic-event';

  /** Dispatches an event named by a property of a constant. */
  fireConstant(): void {
    this.dispatchEvent(new CustomEvent(EVENTS.ready));
  }

  /** Dispatches an event named by a template string. */
  fireTemplate(suffix: string): void {
    this.dispatchEvent(new CustomEvent(`glass-${suffix}`));
  }

  /** Dispatches an event named by a call. */
  fireCall(): void {
    this.dispatchEvent(new CustomEvent(String(EVENTS.ready)));
  }
}
