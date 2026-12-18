// Bundled and loaded in a real browser by dialog-base.test.ts. Test only, never part of the library.
import { css, html, type TemplateResult } from 'lit';
import { define, GlassDialogBase } from '../../packages/core/src/index';

/**
 * A concrete dialog that makes the protected hooks of the base visible. The content is a first button, the default
 * slot and a button that closes with a return value. `calls` logs the hooks (`didOpen`, `didClose`, `exitMotion:<open>`),
 * `events` the host events (`cancel`, `close:<returnValue>`, `beforetoggle` and `toggle` as `type:old>new:cancelable`).
 * Attributes: `guard` (the host prevents `cancel`), `refuse-open` (the host prevents the `beforetoggle` of an open).
 */
export class GlassDialogTest extends GlassDialogBase {
  static tagName = 'glass-dialog-test';

  static override styles = [
    GlassDialogBase.styles,
    css`
      dialog {
        inline-size: 300px;
        block-size: 200px;
        overflow: auto;
      }
    `,
  ];

  readonly calls: string[] = [];
  readonly events: string[] = [];

  /** The test sets this: what the exit waits for besides the transitions. */
  exitMotionTest: (() => Promise<unknown>) | undefined;

  constructor() {
    super();
    for (const type of ['cancel', 'close', 'beforetoggle', 'toggle']) {
      this.addEventListener(type, (event) => {
        const toggle = event as ToggleEvent;
        if (type === 'beforetoggle' || type === 'toggle') {
          this.events.push(`${type}:${toggle.oldState}>${toggle.newState}:${event.cancelable}`);
          if (type === 'beforetoggle' && toggle.newState === 'open' && this.hasAttribute('refuse-open')) event.preventDefault();
        } else if (type === 'cancel') {
          this.events.push('cancel');
          if (this.hasAttribute('guard')) event.preventDefault();
        } else {
          this.events.push(`close:${this.returnValue}`);
        }
      });
    }
  }

  /** What the layer says, for the test (`open` is the property that follows it). */
  get layerOpen(): boolean {
    return this.modalLayer.open;
  }

  protected override renderDialog(): TemplateResult {
    return html`<button id="first" type="button">First</button><slot></slot
      ><button id="done" type="button" @click=${() => void this.close('done')}>Done</button>`;
  }

  protected override exitMotion(): Promise<unknown> {
    this.calls.push(`exitMotion:${this.open}`);
    return this.exitMotionTest?.() ?? Promise.resolve();
  }

  protected override didOpen(): void {
    this.calls.push('didOpen');
  }

  protected override didClose(): void {
    this.calls.push('didClose');
  }
}

/**
 * A subclass like an alert: role `alertdialog`, and a title and a message of its own that name and describe the dialog
 * when the host gives nothing. The attribute `no-title` renders no title (nothing of its own then).
 */
export class GlassAlertTest extends GlassDialogBase {
  static tagName = 'glass-alert-test';

  static override properties = { noTitle: { type: Boolean, attribute: 'no-title' } };

  declare noTitle: boolean;

  protected override get dialogRole(): 'dialog' | 'alertdialog' {
    return 'alertdialog';
  }

  protected override dialogLabelElements(): readonly Element[] {
    return [...this.renderRoot.querySelectorAll('#title')];
  }

  protected override dialogDescriptionElements(): readonly Element[] {
    return [...this.renderRoot.querySelectorAll('#message')];
  }

  protected override renderDialog(): TemplateResult {
    return html`${this.noTitle ? '' : html`<h2 id="title">Delete?</h2>`}<p id="message">This cannot be undone.</p>
      <button id="ok" type="button">OK</button>`;
  }
}

const api = {
  define: () => define(GlassDialogTest, GlassAlertTest),
};

declare global {
  interface Window {
    glassDialog: typeof api;
  }
}

window.glassDialog = api;
