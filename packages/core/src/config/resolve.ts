import { SETTINGS, type GlassSettingDefinition, type GlassSettingName, type GlassSettings } from './settings';
import { getConfig } from './store';
import { flatTreeParent, shadowHostsAbove } from './tree';

/**
 * Finds the nearest `<glass-config>` area above a node.
 *
 * The walk follows the flat tree: from a node to the slot it is assigned to,
 * else to its parent, and from a shadow root to its host. Behaviour settings
 * follow the same path as CSS inheritance, so an element inside a shadow root
 * or a slot sees the same area as its styles do. The node itself is not checked.
 */
export function findConfigArea(node: Node): Element | null {
  for (const area of configAreas(node)) if (area.localName === 'glass-config') return area;
  return null;
}

/**
 * All areas above a node, nearest first: each `<glass-config>`, and each shadow host the node sits in. A shadow host
 * acts as an area for its shadow tree, so `<glass-button renderer="svg">` sets the glass inside its own shadow root. An element
 * whose class has `static slottedArea = true` is also an area for its light children: the items of a `glass-tree` are parts of it.
 */
function* configAreas(node: Node): Generator<Element> {
  const hosts = new Set<Element>(shadowHostsAbove(node));
  for (let next = flatTreeParent(node); next; next = flatTreeParent(next)) {
    const slottedArea = (next.constructor as { slottedArea?: boolean }).slottedArea === true;
    if (slottedArea || (next as Element).localName === 'glass-config' || hosts.has(next as Element)) yield next as Element;
  }
}

/**
 * Reads one setting from an element or an area: the Lit property when the class
 * declares one with that name, else the attribute. Unset and invalid values
 * give `undefined`.
 */
function readLocal<K extends GlassSettingName>(element: Element, name: K): GlassSettings[K] | undefined {
  const definition = SETTINGS[name] as unknown as GlassSettingDefinition<GlassSettings[K]>;
  const declared = (element.constructor as { elementProperties?: Map<PropertyKey, unknown> }).elementProperties?.has(name);
  const raw = declared ? (element as unknown as Record<string, unknown>)[name] : element.getAttribute(definition.attribute);
  if (raw === null || raw === undefined) return undefined;
  return definition.parse(raw);
}

/**
 * True when a setting has a value from the component, an area or `configure()`, so the built-in
 * default (which may depend on the element) is not in play. Same order as `resolveSetting`.
 */
export function isSettingExplicit(element: Element, name: GlassSettingName): boolean {
  const definition = SETTINGS[name];
  if (definition.scope === 'three-levels') {
    if (readLocal(element, name) !== undefined) return true;
    for (const area of configAreas(element)) {
      if (readLocal(area, name) !== undefined) return true;
    }
  }
  return getConfig()[name] !== undefined;
}

/**
 * The one resolve function (A2, D: P1, P2). Returns the value of a setting for an element:
 *
 * 1. The setting on the component (property or attribute).
 * 2. The nearest area that has a valid value: a `<glass-config>`, or a shadow host whose own setting attribute
 *    is set (the host is an area for its shadow tree). Areas nest like the CSS cascade.
 * 3. The global value from `configure()`.
 * 4. The built-in default (or the default that depends on the element).
 *
 * Global-only settings skip steps 1 and 2. A missing or invalid value falls through to the next step.
 */
export function resolveSetting<K extends GlassSettingName>(element: Element, name: K): GlassSettings[K] {
  const definition = SETTINGS[name] as unknown as GlassSettingDefinition<GlassSettings[K]>;
  if (definition.scope === 'three-levels') {
    const own = readLocal(element, name);
    if (own !== undefined) return own;
    for (const area of configAreas(element)) {
      const value = readLocal(area, name);
      if (value !== undefined) return value;
    }
  }
  const global = getConfig()[name];
  if (global !== undefined) return global;
  return definition.defaultFor?.(element) ?? definition.default;
}
