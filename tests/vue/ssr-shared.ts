// What the server-rendering tests (source and built) expect, and how they run the no-DOM process.
import { expect } from 'bun:test';
import { resolve } from 'node:path';

const here = resolve(import.meta.dir);

export interface SsrResult {
  before: Record<string, string>;
  after: Record<string, string>;
  switch: string;
  button: string;
  icon: string;
  /** A scroll view with children and a vertical separator (S04). */
  scrollView: string;
  separator: string;
  /** A titled box and a card link (S18). */
  box: string;
  card: string;
  /** A disclosure group, a disclosure button and an accordion (S18). */
  disclosureGroup: string;
  disclosureButton: string;
  accordion: string;
  /** A split view, a split pane and an inspector (S36). */
  splitView: string;
  splitPane: string;
  inspector: string;
  /** A backdrop given a gradient object, and one given its JSON text. */
  backdropObject: string;
  backdropText: string;
  /** Tags found in `customElements` after rendering. */
  registered: string[];
}

/** Runs tests/vue/ssr-run.ts in a new Bun process and returns what it printed. Fails with its output if it threw. */
export async function runNoDom(mode: 'source' | 'built', entry: string): Promise<SsrResult> {
  const proc = Bun.spawn([process.execPath, resolve(here, 'ssr-run.ts'), mode, entry], { stdout: 'pipe', stderr: 'pipe' });
  const [code, out, err] = await Promise.all([proc.exited, new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
  if (code !== 0) throw new Error(`the no-DOM process failed (${code}):\n${err}\n${out}`);
  const line = out.split('\n').find((l) => l.startsWith('RESULT '));
  if (!line) throw new Error(`the no-DOM process printed no result:\n${out}\n${err}`);
  return JSON.parse(line.slice('RESULT '.length)) as SsrResult;
}

/** The same checks for both: no DOM before and after, so setup on the server registered nothing and did not throw. */
export function expectServerOutput(result: SsrResult): void {
  // No DOM globals. (`customElements` is a Lit shim once core has loaded, so it is not part of this check.)
  const none = { document: 'undefined', window: 'undefined', HTMLElement: 'undefined' };
  for (const globals of [result.before, result.after]) {
    expect({ document: globals.document, window: globals.window, HTMLElement: globals.HTMLElement }).toEqual(none);
  }
  expect(result.before.customElements).toBe('undefined'); // before core is imported
  expect(result.registered).toEqual([]);
  // Model value and properties are left out, attributes are written, false is no attribute.
  expect(result.switch).toBe('<glass-switch name="wifi" disabled motion="none"></glass-switch>');
  expect(result.button).toBe('<glass-button name="action" value="save">Save</glass-button>');
  expect(result.icon).toBe('<glass-tabler-icon></glass-tabler-icon>');
  // S04 W-3: the plain tag, its attributes and the light children; no `tabindex` (the element adds it after it measured).
  expect(result.scrollView).toBe('<glass-scroll-view edge-effect="hard" edges="top leading" scrollbar="hidden" aria-label="Inbox">Row 1</glass-scroll-view>');
  expect(result.separator).toBe('<glass-separator orientation="vertical" inset="leading"></glass-separator>');
  // S18: the plain tags with their attributes and the light children.
  expect(result.box).toBe('<glass-box label="Account">Body</glass-box>');
  expect(result.card).toBe('<glass-card href="/plans/pro" target="_blank">Pro</glass-card>');
  expect(result.disclosureGroup).toBe('<glass-disclosure-group label="More" open name="faq">Body</glass-disclosure-group>');
  expect(result.disclosureButton).toBe('<glass-disclosure-button label="Details">Body</glass-disclosure-button>');
  expect(result.accordion).toBe('<glass-accordion>Items</glass-accordion>');
  // S36: the plain tags with their attributes (numbers and booleans) and the light children.
  expect(result.splitView).toBe('<glass-split-view compact-pane="detail">Panes</glass-split-view>');
  expect(result.splitPane).toBe('<glass-split-pane name="sidebar" width="280" fixed label="Sidebar">Sidebar</glass-split-pane>');
  expect(result.inspector).toBe('<glass-inspector open label="Details">Details</glass-inspector>');
  // An object for a prop that also has an attribute is a property: the server writes no attribute for it (no
  // "[object Object]", no literal ".gradient"), while the JSON text is the attribute.
  expect(result.backdropObject).toBe('<glass-backdrop></glass-backdrop>');
  expect(result.backdropText).toBe('<glass-backdrop gradient="{&quot;type&quot;:&quot;linear&quot;,&quot;angle&quot;:90,&quot;stops&quot;:[[0,&quot;red&quot;],[1,&quot;blue&quot;]]}"></glass-backdrop>');
}
