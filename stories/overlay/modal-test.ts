import { css, html, type TemplateResult } from 'lit';
import { GlassElement } from '../../packages/core/src/glass-element';
import { ModalController, modalStyles } from '../../packages/core/src/overlay/modal';

/**
 * Test element of the modal layer (G15b). It lives outside `src`, so it never ships.
 *
 * It has an opener button, long content behind the modal, and a `<dialog>` in its shadow root with a text field, a
 * nested popover (G15a), a guard toggle (a checked toggle prevents `cancel`, so Esc cannot close it) and a button that
 * opens a second modal on top. The layer has no glass surface; that belongs to the real dialog (S11).
 *
 * @tagname glass-modal-test
 * @attr {boolean} inner - Marks the stacked modal. It has no opener, no long content and no inner modal of its own.
 */
export class GlassModalTest extends GlassElement {
  static tagName = 'glass-modal-test';

  static override styles = [
    modalStyles,
    css`
      :host {
        display: block;
        color: var(--glass-color-label);
      }
      dialog {
        width: 320px;
        padding: var(--glass-space-content);
        background: var(--glass-color-background-secondary);
        color: var(--glass-color-label);
        border: 1px solid var(--glass-color-fill);
      }
      dialog::backdrop {
        background: rgb(0 0 0 / 0.4);
      }
      button,
      input {
        background: var(--glass-color-fill);
        color: var(--glass-color-label);
        border: 1px solid var(--glass-color-label);
      }
      .behind {
        height: 1600px;
      }
    `,
  ];

  /** The modal layer. */
  readonly modal: ModalController;

  /** Whether `cancel` is prevented. */
  guard = false;

  constructor() {
    super();
    this.modal = new ModalController(this, { dialog: () => this.renderRoot.querySelector('dialog') });
    this.addEventListener('cancel', (event) => {
      if (this.guard) event.preventDefault();
    });
  }

  protected override render(): TemplateResult {
    const inner = this.hasAttribute('inner');
    return html`
      ${inner ? null : html`<button id="opener" type="button" @click=${() => void this.modal.show()}>Open modal</button>`}
      ${inner ? null : html`<div class="behind"><p>Long content behind the modal.</p></div>`}
      <dialog aria-label=${inner ? 'Stacked modal' : 'Modal'}>
        <p>${inner ? 'Stacked modal' : 'Modal'}</p>
        <input type="text" aria-label="Name" />
        <glass-popover-test id="popover" popover-mode="auto" placement="bottom"><p>Popover in the modal</p></glass-popover-test>
        <button type="button" commandfor="popover" command="toggle-popover">Popover</button>
        <label><input type="checkbox" @change=${(event: Event) => (this.guard = (event.target as HTMLInputElement).checked)} /> Guard</label>
        ${inner
          ? null
          : html`<glass-modal-test id="inner" inner></glass-modal-test>
              <button type="button" @click=${() => void this.renderRoot.querySelector<GlassModalTest>('#inner')?.modal.show()}>Stacked</button>`}
        <button type="button" @click=${() => void this.modal.requestClose('done')}>Close</button>
      </dialog>
    `;
  }
}
