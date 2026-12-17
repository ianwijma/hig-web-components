// Bundled and loaded in a real browser by popover-browser.test.ts. Test only, never part of the library.
import { html, type TemplateResult } from 'lit';
import {
  configure,
  define,
  GlassConfig,
  GlassElement,
  PopoverController,
  popoverStyles,
  type GlassPopoverPlacement,
} from '../../packages/core/src/index';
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

/**
 * A popover host that uses the options added for S09: a placement function, no sheet, and the `hint` mode with
 * `forceMode` (a tooltip). The placement is a plain field, so a test can set it in the same task as `showPopover()`.
 */
export class GlassPopoverOptions extends GlassElement {
  static tagName = 'glass-popover-options';

  static override styles = popoverStyles;

  place: GlassPopoverPlacement = 'bottom';

  readonly layer = new PopoverController(this, {
    mode: 'hint',
    forceMode: true,
    sheet: false,
    placement: () => this.place,
  });

  protected override render(): TemplateResult {
    return html`<slot></slot>`;
  }
}

/** The same host with `sheet` left on and no forced mode: the author's `popover` attribute wins. */
export class GlassPopoverPlain extends GlassElement {
  static tagName = 'glass-popover-plain';

  static override styles = popoverStyles;

  readonly layer = new PopoverController(this, { mode: 'hint' });

  protected override render(): TemplateResult {
    return html`<slot></slot>`;
  }
}

const api = {
  define: () => define(GlassPopoverTest, GlassPopoverExplicit, GlassPopoverOptions, GlassPopoverPlain, GlassConfig),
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
