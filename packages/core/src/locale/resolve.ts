import { resolveSetting } from '../config/resolve';
import { getConfig } from '../config/store';
import { flatTreeParent } from '../config/tree';
import { normalizeLocale } from './cache';
import { getLocaleDirection, type GlassDirection } from './direction';

/**
 * The locale of an element, through the config system (D: P1): the component's `lang`,
 * the nearest `<glass-config>` area, the global `locale`, then the nearest `lang` in the
 * page (crossing shadow roots), the document and the browser language.
 * Always a valid BCP 47 tag. An invalid `lang` counts as not set at its level.
 */
export function resolveLocale(element: Element): string {
  return normalizeLocale(resolveSetting(element, 'locale'));
}

/**
 * True when a valid `dir` (`ltr`, `rtl` or `auto`, any case) is set on the element, on an
 * ancestor (crossing shadow roots) or globally. An invalid value counts as not set.
 */
function hasExplicitDir(element: Element): boolean {
  if (getConfig().dir !== undefined) return true;
  for (let node: Node | null = element; node; node = flatTreeParent(node)) {
    const value = (node as Element).getAttribute?.('dir')?.trim().toLowerCase();
    if (value === 'ltr' || value === 'rtl' || value === 'auto') return true;
  }
  return false;
}

/**
 * The text direction of an element. A `dir` on the component, an area, the global config or
 * an ancestor decides (`dir="auto"` follows the content, as the browser does). When no `dir`
 * is set anywhere, the direction comes from the locale of the element.
 *
 * In that one case the result can differ from CSS `:dir()` and from the `dir` setting: with
 * `<html lang="ar">` and no `dir`, this returns `rtl` while the browser lays the page out
 * `ltr`. This is on purpose (G19: direction from `lang` when no `dir` is set), so a component
 * can follow the language. The app should set `dir` as well, so CSS follows.
 */
export function resolveDirection(element: Element): GlassDirection {
  // The element's own `dir="auto"` is read from its content by the browser, before any area or global level.
  if (element.getAttribute('dir')?.trim().toLowerCase() === 'auto') return element.matches(':dir(rtl)') ? 'rtl' : 'ltr';
  if (hasExplicitDir(element)) return resolveSetting(element, 'dir');
  return getLocaleDirection(resolveLocale(element));
}
