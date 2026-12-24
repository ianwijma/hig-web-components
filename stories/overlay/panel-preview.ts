// Storybook only. Never import this from `packages/*/src`.
// A panel and a HUD panel that live in a frame instead of the window, so many can be shown side by side (like anchored-dialog-preview.ts).
// Moving and resizing work in the frame.
import { css, html, type TemplateResult } from 'lit';
import { GlassHudPanel } from '../../packages/core/src/components/hud-panel/hud-panel';
import { GlassPanel } from '../../packages/core/src/components/panel/panel';
import type { ModalController } from '../../packages/core/src/overlay/modal';
import { dropFocus, PreviewLayer } from './anchored-dialog-preview';

/** The frame (320 by 300). `media` puts dark flat colours behind the panel, else the page and a few discs. */
const frameStyles = css`
  :host {
    display: block;
    position: relative;
    flex: none;
    inline-size: 320px; /* glass-allow-value: story frame */
    block-size: 300px; /* glass-allow-value: story frame */
    overflow: hidden;
    /* A fixed dialog is placed against the frame. */
    contain: layout paint;
    outline: 1px solid var(--glass-color-fill);
    background: var(--glass-color-background);
  }
  .behind {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background:
      radial-gradient(circle at 20% 25%, var(--glass-color-pink) 0 60px, transparent 61px),
      radial-gradient(circle at 85% 45%, var(--glass-color-yellow) 0 70px, transparent 71px),
      radial-gradient(circle at 40% 85%, var(--glass-color-blue) 0 70px, transparent 71px);
  }
  :host([media]) .behind {
    background: linear-gradient(90deg, #14213d 0 34%, #3d1435 34% 67%, #143d2b 67%);
  }
  :host([bare]) .behind {
    display: none;
  }
  :host([bare]) {
    background: none;
  }
`;

const behind = html`<div class="behind" aria-hidden="true"></div>`;

/**
 * `glass-panel-preview`: the panel in a frame, for the stories. The same shadow DOM; the layer opens it in the frame, not in the top layer.
 *
 * @tagname glass-panel-preview
 */
export class GlassPanelPreview extends GlassPanel {
  static override tagName = 'glass-panel-preview';
  static override styles = [GlassPanel.styles, frameStyles];

  constructor() {
    super();
    (this as unknown as { modalLayer: ModalController }).modalLayer = new PreviewLayer(this) as unknown as ModalController;
  }

  dialog(): HTMLDialogElement | null {
    return this.renderRoot.querySelector('dialog');
  }

  protected override panelRoom(): { width: number; height: number } {
    return { width: this.clientWidth, height: this.clientHeight };
  }

  protected override didOpen(): void {
    super.didOpen();
    dropFocus(this);
  }

  protected override render(): TemplateResult {
    return html`${behind}${super.render()}`;
  }
}

/**
 * `glass-hud-panel-preview`: the HUD panel in a frame, for the stories.
 *
 * @tagname glass-hud-panel-preview
 */
export class GlassHudPanelPreview extends GlassHudPanel {
  static override tagName = 'glass-hud-panel-preview';
  static override styles = [GlassHudPanel.styles, frameStyles];

  constructor() {
    super();
    (this as unknown as { modalLayer: ModalController }).modalLayer = new PreviewLayer(this) as unknown as ModalController;
  }

  dialog(): HTMLDialogElement | null {
    return this.renderRoot.querySelector('dialog');
  }

  protected override panelRoom(): { width: number; height: number } {
    return { width: this.clientWidth, height: this.clientHeight };
  }

  protected override didOpen(): void {
    super.didOpen();
    dropFocus(this);
  }

  protected override render(): TemplateResult {
    return html`${behind}${super.render()}`;
  }
}
