import { syncAutoPick } from '../glass/auto-pick-loader';
import { devWarn } from './dev';
import { shadowHostsAbove } from './tree';
import { SETTINGS, type GlassSettingDefinition, type GlassSettingName, type GlassSettings } from './settings';

// Plain object literal: no `new` at module load. The listener set is created on first use.
const state: { values: Partial<GlassSettings>; listeners: Set<() => void> | undefined } = {
  values: {},
  listeners: undefined,
};

function definitionOf(name: string): GlassSettingDefinition<unknown> | undefined {
  return Object.hasOwn(SETTINGS, name) ? (SETTINGS[name as GlassSettingName] as GlassSettingDefinition<unknown>) : undefined;
}

function writeCss(definition: GlassSettingDefinition<unknown>, value: unknown): void {
  if (!definition.css || typeof document === 'undefined') return;
  if (value === undefined) document.documentElement.style.removeProperty(definition.css.property);
  else document.documentElement.style.setProperty(definition.css.property, definition.css.toCss(value));
}

/**
 * Sets global config values (step 3 of the resolution order). Mounted components
 * update. An `undefined` value removes the setting, so it falls back to the default.
 * Unknown names and invalid values warn in dev builds and are skipped.
 *
 * @example
 * configure({ renderer: 'webgl', accent: 'browser' });
 */
export function configure(values: Partial<{ [K in GlassSettingName]: GlassSettings[K] | undefined }>): void {
  const target = state.values as Record<string, unknown>;
  let changed = false;
  for (const [name, raw] of Object.entries(values)) {
    const definition = definitionOf(name);
    if (!definition) {
      devWarn(`Unknown setting "${name}" in configure(). It is ignored.`);
      continue;
    }
    if (raw === undefined) {
      if (name in target) {
        delete target[name];
        writeCss(definition, undefined);
        changed = true;
      }
      continue;
    }
    const value = definition.parse(raw);
    if (value === undefined) {
      devWarn(`Invalid value ${JSON.stringify(raw)} for ${name} in configure(). It is ignored.`);
      continue;
    }
    target[name] = value;
    writeCss(definition, value);
    changed = true;
  }
  if (changed) {
    notifyConfigChange();
    syncAutoPick();
  }
}

/** The global values that are set, as a frozen copy. */
export function getConfig(): Readonly<Partial<GlassSettings>> {
  return Object.freeze({ ...state.values });
}

/** Subscribes to config changes (global values and `<glass-config>` areas). Returns a function that unsubscribes. */
export function onConfigChange(listener: () => void): () => void {
  (state.listeners ??= new Set()).add(listener);
  return () => {
    state.listeners?.delete(listener);
  };
}

/**
 * Calls back when a setting attribute changes on a shadow host the node sits in (a shadow host acts as an area for its
 * shadow tree, see `resolveSetting`). Meant for a glass element in a shadow root, which calls it on connect. Returns a function
 * that stops it. Does nothing outside a shadow root.
 */
export function onShadowHostSettingChange(node: Node, listener: () => void): () => void {
  const hosts = [...shadowHostsAbove(node)];
  if (hosts.length === 0 || typeof MutationObserver === 'undefined') return () => {};
  const observer = new MutationObserver(listener);
  const attributeFilter = Object.values(SETTINGS).map((definition) => definition.attribute);
  for (const host of hosts) observer.observe(host, { attributes: true, attributeFilter });
  return () => observer.disconnect();
}

/** Calls every listener. Used by `<glass-config>` when an area changes. */
export function notifyConfigChange(): void {
  if (!state.listeners) return;
  for (const listener of [...state.listeners]) listener();
}

/** Clears all global values and their root CSS properties, then notifies. For tests and Storybook. */
export function resetConfig(): void {
  for (const name of Object.keys(state.values)) {
    const definition = definitionOf(name);
    if (definition) writeCss(definition, undefined);
  }
  state.values = {};
  notifyConfigChange();
  syncAutoPick();
}
