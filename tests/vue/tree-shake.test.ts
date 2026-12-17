// Side-effect-free import of the Vue wrappers (G26 T1, D: Q24): an app that uses one component ships only that
// one, and importing the entry runs nothing.
import { expect, test } from 'bun:test';
import { libraryBundle } from './bundle';

test('an app that imports only GlassSwitch ships no other component', async () => {
  const code = await libraryBundle('./tree-shake-switch.ts');
  expect(code).toContain('glass-switch');
  for (const tag of ['glass-button', 'glass-spinner', 'glass-surface', 'glass-backdrop', 'glass-config', 'glass-tabler-icon', 'glass-svg-icon']) {
    expect(code).not.toContain(tag);
  }
});

test('a bare import of the entry runs nothing at the top level', async () => {
  const code = await libraryBundle('./tree-shake-bare.ts');
  expect(code).not.toContain('defineComponent');
  expect(code).not.toContain('glass-');
  // No statement is left except imports and exports: no call, no registration.
  const topLevel = code.split('\n').filter((line) => /^[A-Za-z_$]/.test(line) && !/^(export|import|\/\/)/.test(line));
  expect(topLevel).toEqual([]);
});
