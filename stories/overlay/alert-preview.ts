// Storybook only. Never import this from `packages/*/src`.
// An alert that sits in a frame, so many alerts can be shown side by side (the sheet has the same: sheet-preview.ts).
import { css, html, type CSSResultGroup, type TemplateResult } from 'lit';
import type { ModalController } from '../../packages/core/src/overlay/modal';
import { GlassAlert } from '../../packages/core/src/components/alert/alert';
import { releaseStartPoint } from './sheet-preview';

/** The size of the frame. */
export const ALERT_FRAME_WIDTH = 360;
export const ALERT_FRAME_HEIGHT = 440;

/**
 * The modal layer of a preview: the dialog opens as a plain (non-modal) dialog inside the frame, with no top layer,
 * no scroll lock and no stack. It answers what the alert and its base ask of a layer.
 */
class PreviewLayer {
  open = false;
  returnValue = '';
  readonly modal = true;
  readonly #alert: GlassAlertPreview;

  constructor(alert: GlassAlertPreview) {
    this.#alert = alert;
  }

  setModal(): void {}

  async show(): Promise<boolean> {
    const dialog = this.#alert.dialog();
    if (!dialog) return false;
    if (!dialog.open) dialog.show();
    this.open = true;
    return true;
  }

  async close(value?: string): Promise<void> {
    if (!this.open) return;
    this.open = false;
    if (value !== undefined) this.returnValue = value;
    this.#alert.dialog()?.close();
    this.#alert.dispatchEvent(new Event('close'));
  }

  async requestClose(value?: string): Promise<boolean> {
    if (!this.open) return true;
    const cancel = new Event('cancel', { cancelable: true });
    this.#alert.dispatchEvent(cancel);
    if (cancel.defaultPrevented) return false;
    await this.close(value);
    return true;
  }
}

/**
 * `glass-alert-preview`: the alert inside a 360 by 440 frame with a dim and some colour behind it, for the stories. It draws the same
 * shadow DOM as the alert and opens non-modal in the frame.
 *
 * @tagname glass-alert-preview
 */
export class GlassAlertPreview extends GlassAlert {
  static override tagName = 'glass-alert-preview';

  static override styles: CSSResultGroup = [
    GlassAlert.styles,
    css`
      :host {
        display: block;
        position: relative;
        flex: none;
        inline-size: ${ALERT_FRAME_WIDTH}px; /* glass-allow-value: story frame */
        block-size: ${ALERT_FRAME_HEIGHT}px; /* glass-allow-value: story frame */
        overflow: hidden;
        /* A fixed dialog is placed against the frame. */
        contain: layout paint;
        border-radius: 24px; /* glass-allow-value: story frame */
        outline: 1px solid var(--glass-color-fill);
        background: var(--glass-color-background);
        color: var(--glass-color-label);
        font: var(--glass-font-body-weight) var(--glass-font-footnote-size) / var(--glass-font-footnote-line-height) var(--glass-font-sans);
      }
      .behind {
        position: absolute;
        inset: 0;
        pointer-events: none;
        background:
          radial-gradient(circle at 20% 15%, var(--glass-color-pink) 0 70px, transparent 71px),
          radial-gradient(circle at 80% 40%, var(--glass-color-yellow) 0 90px, transparent 91px),
          radial-gradient(circle at 30% 80%, var(--glass-color-blue) 0 100px, transparent 101px),
          repeating-linear-gradient(0deg, var(--glass-color-fill) 0 2px, transparent 2px 28px);
      }
      .dim {
        position: absolute;
        inset: 0;
        pointer-events: none;
        background: var(--glass-color-scrim);
      }
      :host(:state(platform-ios)) .dim {
        background: var(--glass-color-alert-scrim);
      }
    `,
  ];

  constructor() {
    super();
    // The alert asks its layer; a preview has its own (there is no modal in a frame).
    (this as unknown as { modalLayer: ModalController }).modalLayer = new PreviewLayer(this) as unknown as ModalController;
  }

  /** The dialog of the alert, for the layer. */
  dialog(): HTMLDialogElement | null {
    return this.renderRoot.querySelector('dialog');
  }

  /** An alert in a frame takes no focus: the page has many of them, and the keyboard run of the stories starts from the start of the page. */
  protected override didOpen(): void {
    super.didOpen();
    const inside = (document.activeElement && this.contains(document.activeElement) ? document.activeElement : this.shadowRoot?.activeElement) as HTMLElement | null;
    if (!inside) return;
    inside.blur();
    releaseStartPoint();
  }

  protected override render(): TemplateResult {
    return html`<div class="behind" aria-hidden="true"></div><div class="dim" aria-hidden="true"></div>${super.render()}`;
  }
}
