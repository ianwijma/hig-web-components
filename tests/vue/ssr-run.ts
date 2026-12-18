// Run by ssr.test.ts and ssr-built.test.ts in a separate Bun process, which has no DOM: no `document`, `window`,
// `customElements` or `HTMLElement`. Usage: bun ssr-run.ts <source|built> <module>. The module exports the wrapper
// components (`GlassSwitch`, `GlassButton`, `GlassTablerIcon`). Importing it is the first thing that can throw.
// Prints one JSON line with what the process saw.
import { dirname } from 'node:path';

const [mode, entry] = process.argv.slice(2) as ['source' | 'built', string];
const globalsOf = () => ({
  document: typeof document,
  window: typeof window,
  customElements: typeof customElements,
  HTMLElement: typeof HTMLElement,
});
const before = globalsOf();

const mod = await import(entry);

type Render = (component: object, props: Record<string, unknown>, text?: string) => Promise<string>;
let render: Render;
if (mode === 'built') {
  // The built package imports `vue` from its own folder: render with that copy.
  const base = dirname(entry);
  const { createSSRApp, h } = await import(Bun.resolveSync('vue', base));
  const { renderToString } = await import(Bun.resolveSync('vue/server-renderer', base));
  render = (component, props, text) => renderToString(createSSRApp({ render: () => h(component, props, text ? () => text : undefined) }));
} else {
  render = mod.render as Render;
}

const icon = { name: 'x', filled: false, nodes: [] };
const gradient = { type: 'linear', angle: 90, stops: [[0, 'red'], [1, 'blue']] };
const result = {
  before,
  switch: await render(mod.GlassSwitch, { modelValue: true, name: 'wifi', motion: 'none', disabled: true, required: false }),
  button: await render(mod.GlassButton, { name: 'action', value: 'save' }, 'Save'),
  icon: await render(mod.GlassTablerIcon, { icon }),
  backdropObject: await render(mod.GlassBackdrop, { gradient }),
  backdropText: await render(mod.GlassBackdrop, { gradient: JSON.stringify(gradient) }),
  scrollView: await render(mod.GlassScrollView, { edgeEffect: 'hard', edges: 'top leading', scrollbar: 'hidden', 'aria-label': 'Inbox' }, 'Row 1'),
  separator: await render(mod.GlassSeparator, { inset: 'leading', orientation: 'vertical' }),
  box: await render(mod.GlassBox, { label: 'Account' }, 'Body'),
  card: await render(mod.GlassCard, { href: '/plans/pro', target: '_blank' }, 'Pro'),
  disclosureGroup: await render(mod.GlassDisclosureGroup, { label: 'More', open: true, name: 'faq' }, 'Body'),
  disclosureButton: await render(mod.GlassDisclosureButton, { label: 'Details', open: false }, 'Body'),
  accordion: await render(mod.GlassAccordion, {}, 'Items'),
  splitView: await render(mod.GlassSplitView, { compactPane: 'detail' }, 'Panes'),
  splitPane: await render(mod.GlassSplitPane, { name: 'sidebar', label: 'Sidebar', width: 280, fixed: true }, 'Sidebar'),
  inspector: await render(mod.GlassInspector, { open: true, label: 'Details' }, 'Details'),
  after: globalsOf(),
  // Lit's Node build puts a `customElements` shim on the global when core loads. Setup on the server must not
  // register anything in it.
  registered: ['glass-switch', 'glass-button', 'glass-tabler-icon', 'glass-scroll-view', 'glass-separator'].filter((tag) => typeof customElements !== 'undefined' && customElements.get(tag) !== undefined),
};
console.log(`RESULT ${JSON.stringify(result)}`);
