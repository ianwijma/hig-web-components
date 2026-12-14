// CEM analyzer plugin (G22): marks every event of every class as native or custom, and drops
// the false "definition" the analyzer reports for the define() helper.
//
// The manifest schema has no field for it, but it allows extra fields. This plugin adds
// `"glassKind": "native" | "custom"` to each event. The rule is the P6 / Q23 naming rule:
// a name that starts with `glass-` is a custom event, any other name is a native one.
// The reason of a custom event is its `description` (the text after `@fires glass-x - `).
// Plain JavaScript so the analyzer config and the tests can both load it.

export const CUSTOM_EVENT_PREFIX = 'glass-';

/** @param {string} name */
export function eventKind(name) {
  return name.startsWith(CUSTOM_EVENT_PREFIX) ? 'custom' : 'native';
}

export function glassEventsPlugin() {
  return {
    name: 'glass-events',
    // Runs after the built-in link phases, so inherited events are already copied in.
    packageLinkPhase({ customElementsManifest }) {
      for (const mod of customElementsManifest.modules ?? []) {
        // `customElements.define(element.tagName, element)` inside the `define()` helper is not a
        // definition made on import. The analyzer still reports it, without the required `name`,
        // which breaks the schema. Only that one report is dropped, found by its module (the
        // helper's own file). Any other definition stays, so the manifest check fails on a
        // real register-on-import (D: G1-b), also one with a dynamic name.
        if (mod.exports && /(^|\/)src\/define\.ts$/.test(mod.path)) {
          mod.exports = mod.exports.filter((e) => e.kind !== 'custom-element-definition');
        }
        for (const declaration of mod.declarations ?? []) {
          for (const event of declaration.events ?? []) {
            event.glassKind = eventKind(event.name);
          }
        }
      }
    },
  };
}
