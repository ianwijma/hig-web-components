// Shared by the touch target tests of glass-table and glass-outline-view.
import type { Page } from '@playwright/test';

/** What {@link forceCoarsePointer} found. */
export interface CoarsePointer {
  /** The engine reports `(pointer: coarse)` itself (Chromium and WebKit with touch emulation). */
  readonly native: boolean;
  /** The text of the rules that were made unconditional (none when `native`). */
  readonly forced: string[];
}

/**
 * Makes the `(pointer: coarse)` rules of an element apply in every engine. Where the engine reports a coarse pointer under touch
 * emulation, nothing is done: the real media query is tested. Where it does not (Firefox), every rule inside a
 * `@media (pointer: coarse)` of the shadow root's style sheets (the component's own rules and the token rules on `:host`) is adopted
 * again without its condition, after the others, so it wins the same way the media query would. The test then checks the rules
 * themselves, so it can fail in every engine.
 */
export function forceCoarsePointer(page: Page, selector: string): Promise<CoarsePointer> {
  return page.evaluate((target) => {
    if (matchMedia('(pointer: coarse)').matches) return { native: true, forced: [] };
    const root = document.querySelector(target)!.shadowRoot!;
    const forced: string[] = [];
    const sheet = new CSSStyleSheet();
    const visit = (rules: CSSRuleList): void => {
      for (const rule of rules) {
        if (rule instanceof CSSMediaRule && /pointer:\s*coarse/.test(rule.media.mediaText)) {
          for (const inner of rule.cssRules) {
            sheet.insertRule(inner.cssText, sheet.cssRules.length);
            forced.push(inner.cssText);
          }
        } else if ('cssRules' in rule) {
          visit((rule as CSSGroupingRule).cssRules);
        }
      }
    };
    const sheets = [...root.adoptedStyleSheets, ...[...root.querySelectorAll('style')].map((style) => style.sheet).filter((item): item is CSSStyleSheet => item !== null)];
    for (const item of sheets) visit(item.cssRules);
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
    return { native: false, forced };
  }, selector);
}
