// Storybook only. Never import this from `packages/*/src`.
// A page sheet or a form sheet that sits in a phone frame (compact width) or a tablet frame (regular width), so many can be shown side by side.
import { css, html, type CSSResultGroup, type TemplateResult } from 'lit';
import type { ModalController } from '../../packages/core/src/overlay/modal';
import { GlassFormSheet } from '../../packages/core/src/components/form-sheet/form-sheet';
import { GlassPageSheet } from '../../packages/core/src/components/page-sheet/page-sheet';
import type { SheetRoom } from '../../packages/core/src/components/sheet/sheet';
import { FRAME_HEIGHT, FRAME_WIDTH, holdSheet, PreviewLayer, releaseStartPoint, type HeldSheet } from './sheet-preview';

/** The tablet frame: wide enough for the regular size class (640px and more). */
export const TABLET_WIDTH = 820;
export const TABLET_HEIGHT = 640;

/** The frame of a preview: a phone (compact width) or a tablet (regular width). */
export type CardFrame = 'phone' | 'tablet';

const frameStyles = css`
  :host {
    display: block;
    position: relative;
    flex: none;
    inline-size: ${FRAME_WIDTH}px; /* glass-allow-value: story phone frame */
    block-size: ${FRAME_HEIGHT}px; /* glass-allow-value: story phone frame */
    overflow: hidden;
    /* A fixed dialog is placed against the frame. */
    contain: layout paint;
    border-radius: 48px; /* glass-allow-value: story phone frame */
    outline: 1px solid var(--glass-color-fill);
    background: var(--glass-color-background);
    color: var(--glass-color-label);
    font: var(--glass-font-body-weight) var(--glass-font-footnote-size) / var(--glass-font-footnote-line-height) var(--glass-font-sans);
  }
  :host([frame='tablet']) {
    inline-size: ${TABLET_WIDTH}px; /* glass-allow-value: story tablet frame */
    block-size: ${TABLET_HEIGHT}px; /* glass-allow-value: story tablet frame */
    border-radius: 24px; /* glass-allow-value: story tablet frame */
  }
  .behind {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background:
      radial-gradient(circle at 20% 15%, var(--glass-color-pink) 0 90px, transparent 91px),
      radial-gradient(circle at 80% 40%, var(--glass-color-yellow) 0 120px, transparent 121px),
      radial-gradient(circle at 30% 75%, var(--glass-color-blue) 0 140px, transparent 141px),
      repeating-linear-gradient(0deg, var(--glass-color-fill) 0 2px, transparent 2px 28px);
  }
`;

/** The frame size of a preview. */
function frameSize(frame: CardFrame): { width: number; height: number } {
  return frame === 'tablet' ? { width: TABLET_WIDTH, height: TABLET_HEIGHT } : { width: FRAME_WIDTH, height: FRAME_HEIGHT };
}

/** The room of a preview: its frame, and a fake visual viewport for the on-screen keyboard. */
function frameRoom(frame: CardFrame, viewport: { height: number }): SheetRoom {
  const { height } = frameSize(frame);
  viewport.height = height;
  return { height, compact: false, keyboard: { innerHeight: height, visualViewport: viewport } as SheetRoom['keyboard'] };
}

const properties = { frame: { type: String, reflect: true } };

/**
 * `glass-page-sheet-preview`: the page sheet inside a phone (390 by 844) or tablet (820 by 640) frame, for the stories. The size class
 * follows the frame, not the window. It opens non-modal in the frame.
 *
 * @tagname glass-page-sheet-preview
 * @attr {'phone' | 'tablet'} frame - The frame. `phone` is a compact width, `tablet` a regular one. Default `phone`.
 */
export class GlassPageSheetPreview extends GlassPageSheet {
  static override tagName = 'glass-page-sheet-preview';
  static override styles: CSSResultGroup = [GlassPageSheet.styles, frameStyles];
  static override properties = properties;

  declare frame: CardFrame;
  #viewport = Object.assign(new EventTarget(), { height: FRAME_HEIGHT, offsetTop: 0 });

  constructor() {
    super();
    this.frame = 'phone';
    (this as unknown as { modalLayer: ModalController }).modalLayer = new PreviewLayer(this) as unknown as ModalController;
  }

  dialog(): HTMLDialogElement | null {
    return this.renderRoot.querySelector('dialog');
  }

  override get horizontalSizeClass(): 'compact' | 'regular' {
    return this.frame === 'tablet' ? 'regular' : 'compact';
  }

  protected override didOpen(): void {
    super.didOpen();
    releaseFocus(this);
  }

  protected override measureRoom(): SheetRoom {
    return frameRoom(this.frame, this.#viewport);
  }

  protected override render(): TemplateResult {
    return html`<div class="behind" aria-hidden="true"></div>${super.render()}`;
  }

  hold(state: HeldSheet): Promise<void> {
    return holdSheet(this, state);
  }
}

/**
 * `glass-form-sheet-preview`: the form sheet inside a phone or tablet frame, for the stories (see {@link GlassPageSheetPreview}).
 *
 * @tagname glass-form-sheet-preview
 * @attr {'phone' | 'tablet'} frame - The frame. `phone` is a compact width, `tablet` a regular one. Default `phone`.
 */
export class GlassFormSheetPreview extends GlassFormSheet {
  static override tagName = 'glass-form-sheet-preview';
  static override styles: CSSResultGroup = [GlassFormSheet.styles, frameStyles];
  static override properties = properties;

  declare frame: CardFrame;
  #viewport = Object.assign(new EventTarget(), { height: FRAME_HEIGHT, offsetTop: 0 });

  constructor() {
    super();
    this.frame = 'phone';
    (this as unknown as { modalLayer: ModalController }).modalLayer = new PreviewLayer(this) as unknown as ModalController;
  }

  dialog(): HTMLDialogElement | null {
    return this.renderRoot.querySelector('dialog');
  }

  override get horizontalSizeClass(): 'compact' | 'regular' {
    return this.frame === 'tablet' ? 'regular' : 'compact';
  }

  protected override didOpen(): void {
    super.didOpen();
    releaseFocus(this);
  }

  protected override measureRoom(): SheetRoom {
    return frameRoom(this.frame, this.#viewport);
  }

  protected override render(): TemplateResult {
    return html`<div class="behind" aria-hidden="true"></div>${super.render()}`;
  }

  hold(state: HeldSheet): Promise<void> {
    return holdSheet(this, state);
  }
}

/** A sheet in a frame takes no focus (the page has many of them): it gives back what it took when it opened. */
function releaseFocus(sheet: HTMLElement): void {
  const inside = (document.activeElement && sheet.contains(document.activeElement) ? document.activeElement : sheet.shadowRoot?.activeElement) as HTMLElement | null;
  if (!inside) return;
  inside.blur();
  releaseStartPoint();
}
