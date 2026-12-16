// Bundled and loaded in a real browser by modal-browser.test.ts. Test only, never part of the library.
import { css, html, type TemplateResult } from 'lit';
import { announce, configure, define, GlassConfig, GlassElement, ModalController, modalStyles, type GlassModalClosedBy } from '../../packages/core/src/index';
import { stackedHosts, topModal } from '../../packages/core/src/overlay/modal-manager';
import { GlassPopoverTest } from '../../stories/overlay/popover-test';

/**
 * A modal host. The dialog has a first button, the light DOM content (slotted), and two buttons that close it with a
 * return value. Attributes: `closed-by`, `no-scroll-lock`, `guard` (the host prevents `cancel`), `fallback` (id of the
 * element that gets focus when the opener is gone). Every `cancel` and `close` on the host is logged to `events`.
 */
export class GlassModalTest extends GlassElement {
  static tagName = 'glass-modal-test';

  static override styles = [
    modalStyles,
    css`
      dialog {
        width: 300px;
        height: 200px;
        overflow: auto;
      }
    `,
  ];

  readonly events: string[] = [];

  // The options are getters, so the attributes are read when the modal opens, not in the constructor.
  readonly modal: ModalController;

  constructor() {
    super();
    const host = this;
    this.modal = new ModalController(this, {
      dialog: () => this.renderRoot.querySelector('dialog'),
      get closedBy(): GlassModalClosedBy {
        return (host.getAttribute('closed-by') as GlassModalClosedBy | null) ?? 'closerequest';
      },
      get scrollLock(): boolean {
        return !host.hasAttribute('no-scroll-lock');
      },
      returnFocus: () => document.getElementById(host.getAttribute('fallback') ?? ''),
    });
    this.addEventListener('cancel', (event) => {
      this.events.push('cancel');
      if (this.hasAttribute('guard')) event.preventDefault();
    });
    this.addEventListener('close', (event) => {
      this.events.push(`close:${this.modal.returnValue}:${event.bubbles}:${event.composed}`);
    });
  }

  protected override render(): TemplateResult {
    return html`<dialog>
      <button id="first" type="button">First</button>
      <slot></slot>
      <button id="dismiss" type="button" @click=${() => void this.modal.requestClose('dismissed')}>Dismiss</button>
      <button id="done" type="button" @click=${() => void this.modal.close('done')}>Done</button>
    </dialog>`;
  }
}

/** A launcher with its button in a shadow root: the opener of F5 lives inside a shadow root. `target` is the id of a modal host. */
export class GlassModalLauncher extends GlassElement {
  static tagName = 'glass-modal-launcher';

  static override properties = { target: { type: String } };

  declare target: string;

  protected override render(): TemplateResult {
    return html`<button id="launch" type="button" @click=${() => void (document.getElementById(this.target) as GlassModalTest | null)?.modal.show()}>Open</button>`;
  }
}

const api = {
  define: () => define(GlassModalTest, GlassModalLauncher, GlassPopoverTest, GlassConfig),
  configure,
  announce,
  /** Whether the manager has an open modal. */
  hasModal: (): boolean => topModal() !== undefined,
  /** The ids of the hosts on the modal stack, bottom first. Does not prune. */
  stackIds: (): string[] => stackedHosts().map((host) => host.id),
};

declare global {
  interface Window {
    glassModal: typeof api;
    __defineCalls: number;
    __matchMediaCalls: number;
    __listenerCalls: string[];
    __importing: boolean;
    __dispatched: string[];
  }
}

window.glassModal = api;
