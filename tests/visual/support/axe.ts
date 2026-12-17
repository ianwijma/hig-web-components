import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

/** One accepted axe finding: the rule is not checked inside the elements that match `selector`, and nowhere else is it relaxed. */
export interface AxeException {
  readonly rule: string;
  /** A CSS selector, or a path into shadow roots (`fromShadowDom`: the host selector first, then a selector inside its shadow root). */
  readonly selector: string | { readonly fromShadowDom: readonly string[] };
}

/**
 * The accepted axe findings, all in one place. Keep each one narrow: one rule, and the elements it is about,
 * never a whole story. Every entry is documented in docs/conventions.md.
 */
export const AXE_EXCEPTIONS: readonly AxeException[] = [
  // Filled buttons keep Apple's fill with a white label, about 3.5:1 in light, 3.2:1 to 3.4:1 in dark; Increase Contrast never
  // lowers it (S06-a) (G24b-s, docs/conventions.md section 26).
  {
    rule: 'color-contrast',
    selector:
      'glass-button[variant="bordered-prominent"], glass-button[variant="glass-prominent"], glass-button[button-role="primary"], ' +
      'glass-icon-button[variant="bordered-prominent"], glass-icon-button[variant="glass-prominent"], glass-icon-button[button-role="primary"]',
  },
  // A toggle button that is on in a filled look (bordered-prominent, glass-prominent, or the primary role, which makes it
  // prominent) keeps Apple's accent fill with a white label, about 3.5:1 (S07-o, G24b-s, docs/conventions.md section 26).
  // Only its own label (a path into its shadow root, so slotted content is still checked) and only while on: off it
  // looks bordered/glass, and bordered-tinted on keeps the accent text shade, so those must pass.
  {
    rule: 'color-contrast',
    selector: {
      fromShadowDom: [
        'glass-toggle-button:state(on):is([variant="bordered-prominent"], [variant="glass-prominent"], [button-role="primary"])',
        '.label',
      ],
    },
  },
  // A selected chip keeps Apple's accent fill with a white label, about 3.5:1 (S07-o, S07-b, G24b-s, docs/conventions.md
  // section 26). Only the label of a chip that is on (a path into its shadow root); unselected chips must pass.
  {
    rule: 'color-contrast',
    selector: { fromShadowDom: ['glass-chip:state(on)', '.label'] },
  },
  // The red badge keeps Apple's red with white text, about 3.5:1 (S05-f, G24b-s, docs/conventions.md section 26).
  // Only the badge's own box (a path into its shadow root), so slotted content is still checked.
  {
    rule: 'color-contrast',
    selector: { fromShadowDom: ['glass-badge:not([variant="plain"])', '.badge'] },
  },
  // The plain badge keeps the secondary label colour, about 3.4:1 on white (S05-j). Only its own text (a path into its
  // shadow root, so slotted content is still checked), and not under Increase Contrast, where it uses the primary label colour.
  {
    rule: 'color-contrast',
    selector: { fromShadowDom: ['glass-badge[variant="plain"]:not(:state(more-contrast))', '.text'] },
  },
  // Initials on the grey avatar fill: Apple's lighter grey in light mode, white initials about 2.3:1 (S03-r, docs/conventions.md section 26).
  // Only the initials on the grey fill (a path into the shadow root): not an avatar whose colour is picked from the name (the `tinted`
  // state follows the resolved colour, so `tint` as a property counts too) and not under Increase Contrast, which uses the darker grey
  // (checked by tests/tokens/avatar-colors.test.ts).
  {
    rule: 'color-contrast',
    selector: { fromShadowDom: ['glass-avatar:state(initials):not(:state(tinted)):not(:state(more-contrast))', '.initials'] },
  },
  // A pressed link dims its text to Apple's 0.5 (S06-j), so its colour contrast is below 4.5:1 for as long as it is pressed. Only
  // the anchor of a link that is pressed (the held pressed row); a link at rest is still checked.
  {
    rule: 'color-contrast',
    selector: { fromShadowDom: ['glass-link:state(pressed)', 'a'] },
  },
  // Secondary label text of lists (row subtitle and trailing detail, section header and footer) reaches only about 3.3 to 3.4:1.
  // pending owner decision (S13 contrast question). Only those four slots (the text is slotted light DOM), in every mode:
  // the secondary label colour stays about 3.4:1 under Increase Contrast too.
  {
    rule: 'color-contrast',
    selector: 'glass-list-row > :is([slot="subtitle"], [slot="trailing"]), glass-list-section > :is([slot="header"], [slot="footer"])',
  },
  // The selected row of a focused macOS list: white title on the accent fill, about 4:1 (like the filled buttons above).
  // pending owner decision (S13 contrast question). Only the title of a selected macOS row (a path into its shadow root).
  {
    rule: 'color-contrast',
    selector: { fromShadowDom: ['glass-list-row:state(selected):state(platform-macos)', '.title'] },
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
    for (const exception of exceptions) if (exception.rule === rule) pass.exclude(typeof exception.selector === 'string' ? exception.selector : ({ fromShadowDom: [...exception.selector.fromShadowDom] } as unknown as string));
    passes.push(pass);
  }
  const found: string[] = [];
  for (const pass of passes) {
    const { violations } = await pass.analyze();
    found.push(...violations.flatMap((violation) => violation.nodes.map((node) => `${violation.id}: ${node.target.join(' ')}`)));
  }
  return found;
}
