import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

/** One accepted axe finding: the rule is not checked inside the elements that match `selector`, and nowhere else is it relaxed. */
export interface AxeException {
  readonly rule: string;
  /** A CSS selector, or a path into shadow roots (`fromShadowDom`: the host selector first, then a selector inside its shadow root). */
  readonly selector: string | { readonly fromShadowDom: readonly string[] };
  /** Only in this colour scheme of the page (`light-dark()` of the root says which). Without it: in both. */
  readonly scheme?: 'light' | 'dark';
}

/** Text-level elements: what a list slot may hold for the secondary text exception (not a link, button, control or glass element). */
const TEXT_ELEMENTS = 'span, div, p, small, em, strong, b, i, time, data, code, abbr';

/**
 * The secondary text of a list: a plain text element in the subtitle or trailing slot of a row, or the header or footer slot
 * of a section, with plain text elements only inside it, no role or tab stop, and no colour of its own (`style` with a colour):
 * the text is coloured by the list's secondary label colour. A link, a button, a glass control or a coloured span is not it.
 */
function secondaryText(owner: string, slots: readonly string[]): string {
  const plain = slots.map((slot) => `${owner} > :is(${TEXT_ELEMENTS})[slot="${slot}"]`).join(', ');
  return `:is(${plain}):not([role], [tabindex], [contenteditable], [style*="color"], :has(:not(${TEXT_ELEMENTS}), [role], [tabindex], [style*="color"]))`;
}

/** An element that holds more than plain text: an element that is not a text element, a role, a tab stop, or a colour of its own (the test of `secondaryText`). */
const NOT_PLAIN_CONTENT = `:has(:not(${TEXT_ELEMENTS}), [role], [tabindex], [style*="color"], [contenteditable])`;

/** The tile colours (Apple's green, orange, indigo) whose white label S46-r accepts below 4.5:1; the accent is a tile without `color`. */
const SHORTCUT_TILE_COLORS = ['#34c759', '#ff9500', '#5856d6'] as const;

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
      'glass-icon-button[variant="bordered-prominent"], glass-icon-button[variant="glass-prominent"], glass-icon-button[button-role="primary"], ' +
      'glass-pull-down-button[variant="bordered-prominent"], glass-pull-down-button[variant="glass-prominent"], glass-pull-down-button[button-role="primary"], ' +
      'glass-pop-up-button[variant="bordered-prominent"], glass-pop-up-button[variant="glass-prominent"], glass-pop-up-button[button-role="primary"]',
  },
  // The action buttons of a swipe action are filled (red for destructive, the accent otherwise) with a white label, about 3.5:1
  // (S14-j, the same fill and label as S06-a). Only the label of a glass-button directly in the swipe actions.
  {
    rule: 'color-contrast',
    selector: { fromShadowDom: ['glass-swipe-actions > glass-button', '.label'] },
  },
  // The same fill and white label on a native `<button>` action of a swipe action (icon over label).
  {
    rule: 'color-contrast',
    selector: 'glass-swipe-actions > button',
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
  // Secondary label text of lists (row subtitle and trailing detail, section header and footer) keeps Apple's grey, lowest
  // measured 3.28:1 in light mode (S13-i); dark mode passes (5.93), so only light mode. Only plain text in those four slots
  // (slotted light DOM, coloured by the list): a link, a button, a glass control or text with its own colour is still checked.
  {
    rule: 'color-contrast',
    scheme: 'light',
    selector: `${secondaryText('glass-list-row', ['subtitle', 'trailing'])}, ${secondaryText('glass-list-section', ['header', 'footer'])}`,
  },
  // The help text of a form row keeps Apple's secondary label grey, like the subtitle of a list row (S14-t, S13-i): 3.28:1 in light mode
  // (measured: see the S14-t row of docs/decisions.md); dark mode passes. Only plain text in the `help` slot of a form row (the same test
  // as the list text above: no link, button, glass control, role, tab stop or colour of its own); light mode only.
  {
    rule: 'color-contrast',
    scheme: 'light',
    selector: secondaryText('glass-form-row', ['help']),
  },
  // The title of a menu section keeps Apple's secondary label grey (#8a8a8e), 3.43:1 on white in light mode (S10-m, like the list
  // header, S13-i); dark mode passes. The title is `aria-hidden` (the section's `label` names the group). Only its own box (a path
  // into the shadow root of the section), light mode only.
  {
    rule: 'color-contrast',
    scheme: 'light',
    selector: { fromShadowDom: ['glass-menu-section', '.title'] },
  },
  // iOS dims a menu while its submenu is open (state `covered`, S10-d); macOS does not dim. Axe multiplies the dimming through the DOM, and the submenu is a
  // DOM descendant of the dimmed menu, so it reads the labels of the open submenu as dimmed too, although a top layer popover is not
  // drawn dimmed (3.6 to 3.9:1 measured). Only the item labels of a covered iOS menu and of the submenus inside it, light mode only.
  {
    rule: 'color-contrast',
    scheme: 'light',
    selector: { fromShadowDom: ['glass-menu:state(covered):state(platform-ios) glass-menu-item', '.label'] },
  },
  // The selected row of a focused macOS list: white text on the accent fill, lowest measured 3.52:1 in light and 3.23:1 in dark
  // mode (S13-i, S13-p, like the filled buttons above). Only the row's own text, in both modes: the title (a path into its shadow
  // root) and the plain text of its subtitle and trailing detail. A link, a button or a glass control inside is still checked.
  {
    rule: 'color-contrast',
    selector: { fromShadowDom: ['glass-list-row:state(selected):state(platform-macos)', '.title'] },
  },
  {
    rule: 'color-contrast',
    selector: secondaryText('glass-list-row:state(selected):state(platform-macos)', ['subtitle', 'trailing']),
  },
  // The label and icon of an unselected tab bar item keep Apple's secondary grey, 3.43:1 in light mode (S34-m, like the lists
  // above); dark mode passes, so only light mode. Only the item's own plain label and icon (paths into its shadow root), and only
  // while its slotted label is plain text: a link, a button, a glass control, an icon of the app, or text with its own colour inside
  // the item (the same test as `secondaryText` above) means the item is checked. A selected item, the badge and anything else in
  // the bar is still checked.
  {
    rule: 'color-contrast',
    scheme: 'light',
    selector: {
      fromShadowDom: [`glass-tab-bar-item:not(:state(selected)):not([style*="color"], ${NOT_PLAIN_CONTENT})`, '.label, .glyph'],
    },
  },
  // The red badge of a tab bar item keeps Apple's red with white text, 3.56:1 in light and 3.43:1 in dark mode (S34-n, S05-f, which
  // has no mode limit either). S05-f's entry above cannot reach a badge inside the shadow root of an item. Only the badge's own
  // box (a path into the item's shadow root, then the badge's), in both modes; slotted content is still checked.
  {
    rule: 'color-contrast',
    selector: { fromShadowDom: ['glass-tab-bar-item', 'glass-badge:not([variant="plain"])', '.badge'] },
  },
  // The subtitle of a quick actions item keeps Apple's secondary label grey on glass, about 3.4:1 in light mode (S46-s, like the
  // menu section title above and S10-l); dark mode passes. Only plain text in the subtitle slot of an item of the quick actions
  // (slotted light DOM): a link, a button, a glass control or text with its own colour is still checked.
  {
    rule: 'color-contrast',
    scheme: 'light',
    selector: secondaryText('glass-quick-actions > glass-menu-item', ['subtitle']),
  },
  // The shortcut tile keeps the Spotlight look: a white label on the accent (3.5:1) or on the tile colours of the stories, Apple's
  // green, orange and indigo, which are lower, as on Apple's tiles (S46-r, like the filled buttons above and G24b-s). Only the
  // tile's own label (a path into its shadow root, so slotted content is still checked) and only those colours: a tile with any
  // other colour (a white label on yellow, say) is still checked.
  {
    rule: 'color-contrast',
    selector: {
      fromShadowDom: [
        `glass-shortcut-tile:is(:not([color]), [color=""], ${SHORTCUT_TILE_COLORS.map((color) => `[color="${color}"]`).join(', ')})`,
        '.label',
      ],
    },
  },
  // The group header of a sidebar is a tree item (S37, APG tree view): the hook of `GlassDisclosureBase` gives its `<summary>` the role
  // `treeitem` (with aria-level and aria-expanded) and its `<details>` no role, and the content the role `group`. ARIA in HTML permits no
  // role on these two elements, so the best-practice rule `aria-allowed-role` flags them; browsers and screen readers do apply the
  // roles. Only the `summary[role=treeitem]` and the `details[role=none]` of a disclosure group in a sidebar (a tree): a plain disclosure,
  // and a group in a sidebar of links, is still checked.
  {
    rule: 'aria-allowed-role',
    selector: { fromShadowDom: ['glass-sidebar glass-disclosure-group', ':is(summary[role="treeitem"], details[role="none"])'] },
  },
  // The title of a section in the overflow menu of a toolbar keeps Apple's secondary label grey, 3.43:1 on white in light mode (S32-r, the
  // same choice as S10-m, whose entry cannot reach a menu inside the shadow root of a bar). Only the title of a section (a path from the bar
  // through the menu to the section's shadow root), light mode only; the items of the menu are still checked.
  {
    rule: 'color-contrast',
    scheme: 'light',
    selector: { fromShadowDom: ['glass-toolbar, glass-bottom-toolbar, glass-window-toolbar', 'glass-menu-section', '.title'] },
  },
  // The header text of a table takes Apple's secondary label grey, about 3.4:1 on white in light mode (S16-e, the same choice as S10-m and
  // S32-r); dark mode passes. Only the header cells (a path into the shadow root of the table, the sort button and label are inside them),
  // light mode only; the rows are still checked. The sort indicator and resize handle are graphics, not text, and stay visible (3:1).
  {
    rule: 'color-contrast',
    scheme: 'light',
    selector: { fromShadowDom: ['glass-table, glass-outline-view', 'thead th'] },
  },
  // The selected row of a focused table keeps Apple's accent fill with white text, about 3.5:1 (S16-i, the same colours and choice as the
  // selected list row, S13-i and S13-p), in both modes. Only the cells of a selected row while the table has focus (a path into its shadow
  // root); an unfocused selection (grey fill) and every other row are still checked.
  {
    rule: 'color-contrast',
    selector: {
      fromShadowDom: [
        'glass-table:focus-within:not(:state(window-inactive)), glass-outline-view:focus-within:not(:state(window-inactive))',
        'tbody > tr[aria-selected="true"] > td',
      ],
    },
  },
  // The same selected list row inside a column view (S17-k): the entry of the list above cannot reach a row in the shadow root of the view.
  // Only the title of a selected row in the column that has the focus, in both modes; every other row and the grey selection of the other
  // columns are still checked.
  {
    rule: 'color-contrast',
    selector: { fromShadowDom: ['glass-column-view', 'glass-list:focus-within > glass-list-row:state(selected)', '.title'] },
  },
  // The selected item of a focused macOS tree has the colours of the selected list row (S17-k, S13-i, S13-p): its title (a path into its
  // shadow root) and the plain text of its subtitle and trailing detail, in both modes. An unfocused selection is still checked.
  {
    rule: 'color-contrast',
    selector: { fromShadowDom: ['glass-tree:focus-within glass-tree-item:state(selected):state(platform-macos)', '.title'] },
  },
  {
    rule: 'color-contrast',
    selector: secondaryText('glass-tree:focus-within glass-tree-item:state(selected):state(platform-macos)', ['subtitle', 'trailing']),
  },
  // The title of a window toolbar in an inactive window takes the tertiary label colour, as macOS does (S32-e); that is about 1.7:1 on white
  // in light mode (S32-s). Only a plain text title (the same test as `secondaryText`: no link, button, glass control, role, tab stop or colour
  // of its own) of a bar whose window is inactive, light mode only. An active window, the items and everything else in the bar are still checked.
  {
    rule: 'color-contrast',
    scheme: 'light',
    selector: secondaryText('glass-window-toolbar:state(window-inactive)', ['title']),
  },
  // The button labels of a clear alert in light mode are white, like its heading and message, because the 35% dark dim is drawn behind
  // them (G8b-d, G24b-t). Axe cannot see the dim and reads the white label on the light page (D: S12-r). Only the label of a non-primary
  // glass-button (the role the alert styles white; a primary button keeps its filled look and its own exception above) that is a direct child
  // of an alert with glass level clear, light mode only; every other level, dark mode and the text of the alert are still checked.
  {
    rule: 'color-contrast',
    scheme: 'light',
    selector: {
      fromShadowDom: [':is(glass-alert, glass-alert-preview)[glass-level="clear"] > glass-button:not([button-role="primary"])', '.label'],
    },
  },
  // The list of a command palette scrolls and is no Tab stop: it is the listbox popup of the combobox above it, and the arrow keys scroll it
  // (S31-k, APG). Axe allows that for a popup it finds by the id in `aria-controls`; here the input is in the shadow root of the search field, so
  // the reference is an element (`ariaControlsElements`), which axe does not read. Only that one box.
  {
    rule: 'scrollable-region-focusable',
    selector: { fromShadowDom: ['glass-command-palette, glass-command-palette-preview', '.list'] },
  },
  // The shortcut of a command keeps Apple's secondary label grey, about 3.4:1 in light mode (S31-k, the same grey as the trailing detail of a
  // list row, S13-i); dark mode passes. Only the keys of a `glass-kbd` in the trailing slot of a command (a path into its shadow root).
  {
    rule: 'color-contrast',
    scheme: 'light',
    selector: {
      fromShadowDom: [':is(glass-command-palette, glass-command-palette-preview) glass-list-row:not(:state(active)) > glass-kbd[slot="trailing"]', '.key'],
    },
  },
];

/** The colour scheme the page is drawn in: a probe with `light-dark()` under the story root (or the page root) tells. */
export async function pageScheme(page: Page): Promise<'light' | 'dark'> {
  return page.evaluate(() => {
    const parent = document.querySelector('#storybook-root') ?? document.documentElement;
    const probe = document.createElement('span');
    probe.style.color = 'light-dark(rgb(0, 0, 0), rgb(255, 255, 255))';
    parent.append(probe);
    const dark = getComputedStyle(probe).color === 'rgb(255, 255, 255)';
    probe.remove();
    return dark ? 'dark' : 'light';
  });
}

/**
 * Axe violations inside `#storybook-root`, as `<rule>: <target>` strings. Empty means clean.
 * Each excepted rule is run as its own pass: all rules but those over everything, then that one rule
 * with the elements of all its exceptions excluded (two entries for one rule must not flag each other's elements).
 */
export async function axeViolations(page: Page, exceptions: readonly AxeException[] = AXE_EXCEPTIONS): Promise<string[]> {
  // An exception with a `scheme` counts only while the page is in that colour scheme.
  const scheme = exceptions.some((exception) => exception.scheme) ? await pageScheme(page) : 'light';
  const active = exceptions.filter((exception) => exception.scheme === undefined || exception.scheme === scheme);
  const passes = [new AxeBuilder({ page }).include('#storybook-root').disableRules(exceptions.map((exception) => exception.rule))];
  for (const rule of new Set(exceptions.map((exception) => exception.rule))) {
    const pass = new AxeBuilder({ page }).include('#storybook-root').withRules([rule]);
    for (const exception of active) if (exception.rule === rule) pass.exclude(typeof exception.selector === 'string' ? exception.selector : ({ fromShadowDom: [...exception.selector.fromShadowDom] } as unknown as string));
    passes.push(pass);
  }
  const found: string[] = [];
  for (const pass of passes) {
    const { violations } = await pass.analyze();
    found.push(...violations.flatMap((violation) => violation.nodes.map((node) => `${violation.id}: ${node.target.join(' ')}`)));
  }
  return found;
}
