import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

/** One accepted axe finding: the rule is not checked inside the elements that match `selector`, and nowhere else is it relaxed. */
export interface AxeException {
  readonly rule: string;
  readonly selector: string;
}

/**
 * The accepted axe findings, all in one place. Keep each one narrow: one rule, and the elements it is about,
 * never a whole story. Every entry is documented in docs/conventions.md.
 */
export const AXE_EXCEPTIONS: readonly AxeException[] = [
  // Filled buttons keep Apple's fill with a white label, about 3.5:1 (G24b-s, docs/conventions.md section 26).
  {
    rule: 'color-contrast',
    selector: 'glass-button[variant="bordered-prominent"], glass-button[variant="glass-prominent"], glass-button[button-role="primary"]',
  },
];

/**
 * Axe violations inside `#storybook-root`, as `<rule>: <target>` strings. Empty means clean.
 * Each exception is run as its own pass: all rules but that one over everything, then that one rule
 * with the matching elements excluded.
 */
export async function axeViolations(page: Page, exceptions: readonly AxeException[] = AXE_EXCEPTIONS): Promise<string[]> {
  const passes = [new AxeBuilder({ page }).include('#storybook-root').disableRules(exceptions.map((exception) => exception.rule))];
  for (const { rule, selector } of exceptions) {
    passes.push(new AxeBuilder({ page }).include('#storybook-root').exclude(selector).withRules([rule]));
  }
  const found: string[] = [];
  for (const pass of passes) {
    const { violations } = await pass.analyze();
    found.push(...violations.flatMap((violation) => violation.nodes.map((node) => `${violation.id}: ${node.target.join(' ')}`)));
  }
  return found;
}
