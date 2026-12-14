// A module that registers an element when it is imported. This breaks D: G1-b, so the
// manifest check must fail on it. Used by tests/manifest/manifest.test.ts only. Never imported.
import { GlassElement } from '../../../packages/core/src/glass-element';

/** An element that registers itself on import. */
export class GlassRegistersOnImport extends GlassElement {
  static tagName = 'glass-registers-on-import';
}

customElements.define(GlassRegistersOnImport.tagName, GlassRegistersOnImport);
