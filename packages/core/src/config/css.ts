import { SETTINGS, type GlassSettingDefinition } from './settings';

/**
 * Writes the element's own three-levels CSS settings (`color-scheme`, `accent`)
 * as custom properties on the element, so the CSS cascade carries them to
 * descendants. An absent or invalid attribute removes the property.
 */
export function applyCssSettings(element: HTMLElement): void {
  for (const definition of Object.values(SETTINGS) as GlassSettingDefinition<unknown>[]) {
    if (definition.scope !== 'three-levels' || !definition.css) continue;
    const value = definition.parse(element.getAttribute(definition.attribute));
    if (value === undefined) element.style.removeProperty(definition.css.property);
    else element.style.setProperty(definition.css.property, definition.css.toCss(value));
  }
}
