// Bundled and loaded in a real browser by form-row.test.ts.
// The classes are imported from their own files: this module must define nothing by itself.
import { define } from '../../packages/core/src/index';
import { GlassFormRow } from '../../packages/core/src/components/form-row/form-row';
import { GlassList } from '../../packages/core/src/components/list/list';
import { GlassListRow } from '../../packages/core/src/components/list-row/list-row';
import { GlassListSection } from '../../packages/core/src/components/list-section/list-section';
import { GlassSidebar } from '../../packages/core/src/components/sidebar/sidebar';
import { GlassSwitch } from '../../packages/core/src/components/switch/switch';
import { GlassTextField } from '../../packages/core/src/components/text-field/text-field';
import { GlassTokenField } from '../../packages/core/src/components/token-field/token-field';

const api = {
  defineAll: () => define(GlassList, GlassListRow, GlassListSection, GlassFormRow, GlassSwitch, GlassTextField, GlassTokenField),
  defineBase: () => define(GlassList, GlassListRow, GlassListSection, GlassFormRow),
  defineSidebar: () => define(GlassSidebar),
  defineSwitch: () => define(GlassSwitch),
  defineTextField: () => define(GlassTextField),
  GlassFormRow,
};

declare global {
  interface Window {
    glassFormRow: typeof api;
  }
}

window.glassFormRow = api;
