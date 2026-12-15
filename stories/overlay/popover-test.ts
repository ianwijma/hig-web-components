import { css, html, type TemplateResult } from 'lit';
import { GlassElement } from '../../packages/core/src/glass-element';
import {
  PopoverController,
  popoverStyles,
  type GlassPopoverMode,
  type GlassPopoverPlacement,
} from '../../packages/core/src/overlay/popover';

/**
 * Test element of the popover layer (G15a). It lives outside `src`, so it never ships.
 *
 * It is a popover host with a plain background so it shows in snapshots. The light DOM content is slotted.
 * Point a button at it with `commandfor` and `command="toggle-popover"`. The `popover-mode` and `placement`
 * attributes are read when the element connects. The layer has no glass surface; that belongs to the real
 * popover (S09).
 *
 * @tagname glass-popover-test
 * @slot - Content of the popover.
 * @attr {'auto' | 'manual'} popover-mode - Popover mode, `auto` has light dismiss and Esc.
 * @attr {'top' | 'bottom' | 'start' | 'end'} placement - Side of the anchor.
 */
export class GlassPopoverTest extends GlassElement {
  static tagName = 'glass-popover-test';

  static override styles = [
    popoverStyles,
    css`
      :host {
        padding: var(--glass-space-content);
        background: var(--glass-color-background-secondary);
        color: var(--glass-color-label);
        border: 1px solid var(--glass-color-fill);
      }
    `,
  ];

  // The options are getters, so the attributes are read when the element connects, not in the constructor.
  /** The popover layer. Not named `popover`: that is the native IDL attribute of every element. */
  readonly layer: PopoverController;

  constructor() {
    super();
    const host = this;
    this.layer = new PopoverController(this, {
      get mode(): GlassPopoverMode {
        return (host.getAttribute('popover-mode') as GlassPopoverMode | null) ?? 'auto';
      },
      get placement(): GlassPopoverPlacement {
        return (host.getAttribute('placement') as GlassPopoverPlacement | null) ?? 'bottom';
      },
    });
  }

  protected override render(): TemplateResult {
    return html`<slot></slot>`;
  }
}
