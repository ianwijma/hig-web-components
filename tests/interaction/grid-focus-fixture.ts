// Bundled and loaded in a real browser by grid-focus.test.ts. Test only, never part of the library.
import { css, html } from 'lit';
import { define, focusRingStyles, GlassConfig, GlassElement, GridFocusController } from '../../packages/core/src/index';

/** A grid of slotted `[role="gridcell"]` items. The columns come from the CSS `--columns` (default 4). */
export class GlassGridTest extends GlassElement {
  static tagName = 'glass-grid-test';

  static override styles = [
    css`
      :host {
        display: block;
        width: 400px;
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(var(--columns, 4), 1fr);
        gap: 4px;
      }
      ::slotted([role='gridcell']) {
        height: 40px;
      }
    `,
    focusRingStyles,
  ];

  /** The row lists the controller reported, as the labels of every row. */
  rowChanges: string[][][] = [];
  /** Keys the hook saw, and whether it takes keys with Alt. */
  hookKeys: string[] = [];

  readonly grid = new GridFocusController(this, {
    items: () => [...this.children].filter((child): child is HTMLElement => child instanceof HTMLElement && child.getAttribute('role') === 'gridcell'),
    onRowsChange: (rows) => this.rowChanges.push(rows.map((row) => row.map((item) => item.textContent!))),
    onKeyDown: (event) => {
      this.hookKeys.push(event.key);
      return event.altKey;
    },
  });

  protected override willUpdate(): void {
    this.internals.role = 'grid';
    this.internals.ariaLabel = 'Test grid';
  }

  protected override render() {
    return html`<div class="grid"><slot></slot></div>`;
  }
}

const api = {
  define: () => define(GlassConfig, GlassGridTest),
};

declare global {
  interface Window {
    glassGrid: typeof api;
    __defineCalls: number;
    __matchMediaCalls: number;
    __listenerCalls: string[];
    __importing: boolean;
  }
}

window.glassGrid = api;
