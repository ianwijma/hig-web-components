// Bundled and loaded in a real browser by form-row.test.ts.
// The classes are imported from their own files: this module must define nothing by itself.
import { define } from '../../packages/core/src/index';
import { GlassFormRow } from '../../packages/core/src/components/form-row/form-row';
import { GlassList } from '../../packages/core/src/components/list/list';
import { GlassSwitch } from '../../packages/core/src/components/switch/switch';
import { GlassTextField } from '../../packages/core/src/components/text-field/text-field';

const api = {
  defineAll: () => define(GlassList, GlassFormRow, GlassSwitch, GlassTextField),
  defineBase: () => define(GlassList, GlassFormRow),
  defineSwitch: () => define(GlassSwitch),
  GlassFormRow,
};

declare global {
  interface Window {
    glassFormRow: typeof api;
  }
}

window.glassFormRow = api;
