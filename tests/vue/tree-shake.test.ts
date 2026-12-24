// Side-effect-free import of the Vue wrappers (G26 T1, D: Q24): an app that uses one component ships only that
// element, and importing the entry runs nothing (the elements are registered on first use, not on import).
import { beforeAll, expect, test } from 'bun:test';
import { libraryBundle } from './bundle';
import { generateVueWrappers } from './generate';

// The generator reads every component in a process of its own, so it takes longer with each new one (seconds on CI). It is setup, not
// what is tested: without this it counts towards the time limit of whichever test asks for a bundle first.
beforeAll(generateVueWrappers, 120_000);

test('an app that imports only GlassSwitch ships the switch and no other element', async () => {
  const code = await libraryBundle('./tree-shake-switch.ts');
  // The switch class (it is registered by the wrapper) and its tag are in the bundle.
  expect(code).toContain('glass-switch');
  expect(code).toContain('customElements');
  // The bundle is minified, so class names are gone: the tags and the part names are what is left to look for.
  for (const marker of ['glass-button', 'glass-spinner', 'glass-tabler-icon', 'glass-svg-icon', 'glass-backdrop', 'GlassButton', 'GlassSpinner']) {
    expect(code).not.toContain(marker);
  }
  // Each test bundles the library itself, which takes longer with every component.
}, 60_000);

test('a bare import of the entry runs nothing at the top level', async () => {
  const code = await libraryBundle('./tree-shake-bare.ts');
  expect(code).not.toContain('defineComponent');
  expect(code).not.toContain('customElements');
  expect(code).not.toContain('glass-');
  // Nothing is left but imports and exports: no call, no registration.
  expect(code.replace(/import[^;]*;|export[^;]*;|\s/g, '')).toBe('');
}, 60_000);
