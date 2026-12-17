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
  // The red badge keeps Apple's red with white text, about 3.5:1 (S05-f, G24b-s, docs/conventions.md section 26).
  {
    rule: 'color-contrast',
    selector: 'glass-badge:not([variant="plain"])',
  },
];

/**
 * Axe violations inside `#storybook-root`, as `<rule>: <target>` strings. Empty means clean.
 * Each excepted rule is run as its own pass: all rules but those over everything, then that one rule
 * with the elements of all its exceptions excluded (two entries for one rule must not flag each other's elements).
 */
export async function axeViolations(page: Page, exceptions: readonly AxeException[] = AXE_EXCEPTIONS): Promise<string[]> {
  const passes = [new AxeBuilder({ page }).include('#storybook-root').disableRules(exceptions.map((exception) => exception.rule))];
  for (const rule of new Set(exceptions.map((exception) => exception.rule))) {
    const pass = new AxeBuilder({ page }).include('#storybook-root').withRules([rule]);
    for (const exception of exceptions) if (exception.rule === rule) pass.exclude(exception.selector);
    passes.push(pass);
  }
  const found: string[] = [];
  for (const pass of passes) {
    const { violations } = await pass.analyze();
    found.push(...violations.flatMap((violation) => violation.nodes.map((node) => `${violation.id}: ${node.target.join(' ')}`)));
  }
  return found;
}
