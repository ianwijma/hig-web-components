// CEM analyzer plugin (G22). It does three things:
//
// 1. Marks every event of every class as native or custom. The manifest schema has no field for
//    it, but it allows extra fields, so each event gets `"glassKind": "native" | "custom"`. The
//    rule is the P6 / Q23 naming rule: a name that starts with `glass-` is a custom event, any
//    other name is a native one. The reason of a custom event is its `description` (the text
//    after `@fires glass-x - `). An event with no name (a dynamic name) is left unmarked; the
//    manifest check reports it.
// 2. Keeps internal members out of the manifest: names that start with `_`, members keyed by a
//    symbol (`[GROUP_OPT_OUT]`) and members decorated with `@state()`. They are not public API,
//    so docs and wrappers must not see them.
// 3. Drops the false "definition" the analyzer reports for the define() helper.
//
// Plain JavaScript so the analyzer config and the tests can both load it.

export const CUSTOM_EVENT_PREFIX = 'glass-';

/** @param {string} name */
export function eventKind(name) {
  return name.startsWith(CUSTOM_EVENT_PREFIX) ? 'custom' : 'native';
}

/** Name of the nearest enclosing class (or function, for a class made inside a mixin). */
function ownerNames(ts, node) {
  const names = [];
  for (let p = node.parent; p; p = p.parent) {
    if ((ts.isClassDeclaration(p) || ts.isClassExpression(p) || ts.isFunctionDeclaration(p)) && p.name) {
      names.push(p.name.text);
    }
  }
  return names;
}

function hasStateDecorator(ts, node) {
  const decorators = ts.canHaveDecorators(node) ? (ts.getDecorators(node) ?? []) : [];
  return decorators.some((d) => {
    const call = ts.isCallExpression(d.expression) ? d.expression.expression : d.expression;
    return ts.isIdentifier(call) && call.text === 'state';
  });
}

export function glassEventsPlugin() {
  // Owner name -> names of its `@state()` members.
  const stateMembers = new Map();
  // A name in brackets is a member keyed by a symbol (`[GROUP_OPT_OUT]`): the internal links between glass components, never API.
  const isInternal = (owner, name) => name.startsWith('_') || name.startsWith('[') || stateMembers.get(owner)?.has(name) === true;

  return {
    name: 'glass-events',
    collectPhase({ ts, node }) {
      if (!ts.isPropertyDeclaration(node) || !node.name || !ts.isIdentifier(node.name)) return;
      if (!hasStateDecorator(ts, node)) return;
      for (const owner of ownerNames(ts, node)) {
        if (!stateMembers.has(owner)) stateMembers.set(owner, new Set());
        stateMembers.get(owner).add(node.name.text);
      }
    },
    // The analyzer reads `@fires` only above a class, not above a mixin function. Read it here,
    // and add the event to the mixin, so a mixin documents its events like a class does.
    analyzePhase({ ts, node, moduleDoc }) {
      if (!ts.isFunctionDeclaration(node) || !node.name) return;
      const mixin = moduleDoc.declarations?.find((d) => d.kind === 'mixin' && d.name === node.name.text);
      if (!mixin) return;
      for (const tag of ts.getJSDocTags(node)) {
        const tagName = tag.tagName.text;
        if (tagName !== 'fires' && tagName !== 'event') continue;
        const text = typeof tag.comment === 'string' ? tag.comment : (tag.comment ?? []).map((c) => c.text).join('');
        // `@fires {Type} name - description`: the `{Type}` is optional and goes into the event's type.
        const match = /^(?:\{([^}]*)\}\s*)?(\S+)\s*(?:-\s*)?([\s\S]*)$/.exec(text.trim());
        if (!match) continue;
        const [, type, name, description] = match;
        mixin.events ??= [];
        if (mixin.events.some((e) => e.name === name)) continue;
        const defaultType = eventKind(name) === 'custom' ? 'CustomEvent' : 'Event';
        const event = { name, type: { text: type?.trim() || defaultType } };
        if (description) event.description = description.trim();
        mixin.events.push(event);
      }
    },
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
            if (typeof event.name === 'string' && event.name) event.glassKind = eventKind(event.name);
          }
          if (declaration.members) {
            const hidden = new Set();
            declaration.members = declaration.members.filter((m) => {
              const internal = isInternal(m.inheritedFrom?.name ?? declaration.name, m.name);
              if (internal) hidden.add(m.name);
              return !internal;
            });
            if (declaration.attributes) {
              declaration.attributes = declaration.attributes.filter((a) => !hidden.has(a.fieldName));
            }
          }
        }
      }
    },
  };
}
