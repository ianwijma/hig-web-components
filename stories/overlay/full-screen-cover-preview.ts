// Storybook only. Never import this from `packages/*/src`.
// A full-screen cover that sits in a phone frame, so many covers can be shown side by side (the sheet has the same: sheet-preview.ts).
import { css, html, type CSSResultGroup, type TemplateResult } from 'lit';
import type { ModalController } from '../../packages/core/src/overlay/modal';
import { GlassFullScreenCover } from '../../packages/core/src/components/full-screen-cover/full-screen-cover';
import { releaseStartPoint } from './sheet-preview';

/** The size of the frame. */
export const COVER_FRAME_WIDTH = 320;
export const COVER_FRAME_HEIGHT = 560;

/**
 * The modal layer of a preview: the dialog opens as a plain (non-modal) dialog inside the frame, with no top layer,
 * no scroll lock and no stack. It answers what the cover and its base ask of a layer.
 */
class PreviewLayer {
  open = false;
  returnValue = '';
  readonly modal = true;
  readonly #cover: GlassFullScreenCoverPreview;

  constructor(cover: GlassFullScreenCoverPreview) {
    this.#cover = cover;
  }

  setModal(): void {}

  async show(): Promise<boolean> {
    const dialog = this.#cover.dialog();
    if (!dialog) return false;
    if (!dialog.open) dialog.show();
    this.open = true;
    return true;
  }

  async close(value?: string): Promise<void> {
    if (!this.open) return;
    this.open = false;
    if (value !== undefined) this.returnValue = value;
    this.#cover.dialog()?.close();
    this.#cover.dispatchEvent(new Event('close'));
  }

  async requestClose(value?: string): Promise<boolean> {
    if (!this.open) return true;
    const cancel = new Event('cancel', { cancelable: true });
    this.#cover.dispatchEvent(cancel);
    if (cancel.defaultPrevented) return false;
    await this.close(value);
    return true;
  }
}

/**
 * `glass-full-screen-cover-preview`: the cover inside a 320 by 560 frame with some colour behind it, for the stories. It draws the same
 * shadow DOM as the cover and opens non-modal in the frame (a fixed dialog is placed against the frame).
 *
 * @tagname glass-full-screen-cover-preview
 */
export class GlassFullScreenCoverPreview extends GlassFullScreenCover {
  static override tagName = 'glass-full-screen-cover-preview';

  static override styles: CSSResultGroup = [
    GlassFullScreenCover.styles,
    css`
      :host {
        display: block;
        position: relative;
        flex: none;
        inline-size: ${COVER_FRAME_WIDTH}px; /* glass-allow-value: story frame */
        block-size: ${COVER_FRAME_HEIGHT}px; /* glass-allow-value: story frame */
        overflow: hidden;
        contain: layout paint;
        border-radius: 32px; /* glass-allow-value: story frame */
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
          radial-gradient(circle at 30% 80%, var(--glass-color-blue) 0 100px, transparent 101px);
      }
    `,
  ];

  constructor() {
    super();
    // The cover asks its layer; a preview has its own (there is no modal in a frame).
    (this as unknown as { modalLayer: ModalController }).modalLayer = new PreviewLayer(this) as unknown as ModalController;
  }

  /** The dialog of the cover, for the layer. */
  dialog(): HTMLDialogElement | null {
    return this.renderRoot.querySelector('dialog');
  }

  /** A cover in a frame takes no focus: the page has many of them, and the keyboard run of the stories starts from the start of the page. */
  protected override didOpen(): void {
    super.didOpen();
    const inside = (document.activeElement && this.contains(document.activeElement) ? document.activeElement : this.shadowRoot?.activeElement) as HTMLElement | null;
    if (!inside) return;
    inside.blur();
    releaseStartPoint();
  }

  protected override render(): TemplateResult {
    return html`<div class="behind" aria-hidden="true"></div>${super.render()}`;
  }
}
