// Bundled and loaded in a real browser by menu-trigger-browser.test.ts. Test only, never part of the library.
import { html, type TemplateResult } from 'lit';
import { define, GlassElement, MenuTrigger, type MenuTriggerOpen } from '../../packages/core/src/index';

/**
 * A host for the menu trigger helper (S19). Options come from attributes: `for`, `targets`, and `no-context-menu`, `no-long-press`,
 * `no-keyboard`, `no-protect`, `blocked` (canOpen says no). Each open is pushed to `window.__opens`.
 */
export class GlassTriggerHost extends GlassElement {
  static tagName = 'glass-trigger-host';

  readonly binding = new MenuTrigger(this, {
    htmlFor: () => this.getAttribute('for') ?? '',
    targets: () => this.getAttribute('targets') ?? undefined,
    contextMenu: () => !this.hasAttribute('no-context-menu'),
    longPress: () => !this.hasAttribute('no-long-press'),
    keyboard: () => !this.hasAttribute('no-keyboard'),
    protect: () => !this.hasAttribute('no-protect'),
    canOpen: (trigger) => !this.hasAttribute('blocked') && !trigger.hasAttribute('data-nope'),
    onOpen: (open: MenuTriggerOpen) => {
      window.__opens.push({ id: open.trigger.id, reason: open.reason, x: Math.round(open.x), y: Math.round(open.y) });
      // Open as a real menu does, long enough for the helper to see it, unless `stays-closed`.
      if (this.hasAttribute('stays-closed')) return;
      this.showPopover();
      queueMicrotask(() => this.hidePopover());
    },
  });

  override connectedCallback(): void {
    super.connectedCallback();
    this.popover = 'manual';
    this.binding.connect();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.binding.disconnect();
  }

  protected override render(): TemplateResult {
    return html`<slot></slot>`;
  }
}

const api = { defineAll: () => define(GlassTriggerHost) };

declare global {
  interface Window {
    glassMenuTrigger: typeof api;
    __opens: { id: string; reason: string; x: number; y: number }[];
  }
}

window.__opens = [];
window.glassMenuTrigger = api;
