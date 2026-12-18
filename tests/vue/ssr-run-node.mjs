// Run by ssr-built.test.ts with real `node`, from a folder that has the built packages in `node_modules` like an
// installed app. Plain ESM on purpose: no Bun, no loader, no bundler. It imports the package by its name, so the
// `exports` map and the extensions of the built files are what is under test.
// Prints one JSON line with what the process saw (the same shape ssr-run.ts prints).
import { createSSRApp, h } from 'vue';
import { renderToString } from 'vue/server-renderer';

const globalsOf = () => ({
  document: typeof document,
  window: typeof window,
  customElements: typeof customElements,
  HTMLElement: typeof HTMLElement,
});
const before = globalsOf();

const mod = await import('@hig-design/vue');
const render = (component, props, text) => renderToString(createSSRApp({ render: () => h(component, props, text ? () => text : undefined) }));

const icon = { name: 'x', filled: false, nodes: [] };
const gradient = { type: 'linear', angle: 90, stops: [[0, 'red'], [1, 'blue']] };
const result = {
  before,
  switch: await render(mod.GlassSwitch, { modelValue: true, name: 'wifi', motion: 'none', disabled: true, required: false }),
  button: await render(mod.GlassButton, { name: 'action', value: 'save' }, 'Save'),
  icon: await render(mod.GlassTablerIcon, { icon }),
  backdropObject: await render(mod.GlassBackdrop, { gradient: gradient }),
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
  // register anything in it, also not the parts an element is made of.
  registered: ['glass-switch', 'glass-button', 'glass-tabler-icon', 'glass-scroll-view', 'glass-separator', 'glass-surface', 'glass-spinner'].filter(
    (tag) => typeof customElements !== 'undefined' && customElements.get(tag) !== undefined,
  ),
};
console.log(`RESULT ${JSON.stringify(result)}`);
