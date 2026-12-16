// Bundled and loaded in a real browser by popover-browser.test.ts. Test only, never part of the library.
import { html, type TemplateResult } from 'lit';
import { configure, define, GlassConfig, GlassElement, PopoverController, popoverStyles } from '../../packages/core/src/index';
import { GlassPopoverTest } from '../../stories/overlay/popover-test';

export type { GlassPopoverTest };

/** A popover host whose anchor comes from the `anchor` option: the element with the id `explicit`. */
export class GlassPopoverExplicit extends GlassElement {
  static tagName = 'glass-popover-explicit';

  static override styles = popoverStyles;

  // Not named `popover`: that is the native IDL attribute of every element.
  readonly layer = new PopoverController(this, { anchor: () => document.getElementById('explicit') });

  protected override render(): TemplateResult {
    return html`<slot></slot>`;
  }
}

const api = {
  define: () => define(GlassPopoverTest, GlassPopoverExplicit, GlassConfig),
  configure,
};

declare global {
  interface Window {
    glassPopover: typeof api;
    __defineCalls: number;
    __matchMediaCalls: number;
    __listenerCalls: string[];
    __importing: boolean;
    __dispatched: string[];
  }
}

window.glassPopover = api;
