// A mixin whose `@fires` has a `{Type}`. The event must be named `glass-bar` and be custom, so
// the check asks for its entry in custom-events.json. Used by tests/manifest/manifest.test.ts
// only. Never imported.
import { GlassElement } from '../../../packages/core/src/glass-element';

/**
 * A mixin with a typed custom event.
 *
 * @fires {CustomEvent} glass-bar - No native event reports a bar.
 */
export function BarMixin<T extends abstract new (...args: any[]) => GlassElement>(Base: T) {
  abstract class BarElement extends Base {
    /** Does a bar. */
    bar(): void {}
  }
  return BarElement;
}
