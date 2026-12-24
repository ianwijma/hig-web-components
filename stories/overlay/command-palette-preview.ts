// Storybook only. Never import this from `packages/*/src`.
// A command palette that sits in a frame, so many can be shown side by side (on the frame of anchored-dialog-preview.ts).
import { css, type TemplateResult } from 'lit';
import { GlassCommandPalette } from '../../packages/core/src/components/command-palette/command-palette';
import type { ModalController } from '../../packages/core/src/overlay/modal';
import { dropFocus, frame, frameStyles, PreviewLayer } from './anchored-dialog-preview';

/**
 * `glass-command-palette-preview`: the command palette inside a frame, for the stories. The same shadow DOM, opened non-modal in the frame.
 *
 * @tagname glass-command-palette-preview
 */
export class GlassCommandPalettePreview extends GlassCommandPalette {
  static override tagName = 'glass-command-palette-preview';
  static override styles = [
    GlassCommandPalette.styles,
    frameStyles,
    css`
      :host {
        inline-size: 500px; /* glass-allow-value: story frame */
        block-size: 460px; /* glass-allow-value: story frame */
      }
      /* macOS does not dim the page. */
      :host(:state(platform-macos)) .dim {
        background: none;
      }
    `,
  ];

  constructor() {
    super();
    (this as unknown as { modalLayer: ModalController }).modalLayer = new PreviewLayer(this) as unknown as ModalController;
  }

  dialog(): HTMLDialogElement | null {
    return this.renderRoot.querySelector('dialog');
  }

  protected override didOpen(): void {
    super.didOpen();
    dropFocus(this);
  }

  protected override render(): TemplateResult {
    return frame(super.render());
  }
}
