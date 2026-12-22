// Storybook only. Never import this from `packages/*/src`.
// A sheet that sits in a phone frame, so many sheets can be shown side by side.
import { css, html, type CSSResultGroup, type TemplateResult } from 'lit';
import type { ModalController } from '../../packages/core/src/overlay/modal';
import { GlassSheet, type SheetRoom } from '../../packages/core/src/components/sheet/sheet';

/** The size of the phone frame. */
export const FRAME_WIDTH = 390;
export const FRAME_HEIGHT = 844;

/** What a story can force on a sheet that is held for a screenshot. All are px, `undefined` leaves the value alone. */
export interface HeldSheet {
  /** The height of the sheet (between two detents while a drag is held). */
  height?: number;
  /** How far the sheet is pulled below its smallest detent. */
  pull?: number;
  /** How far the sheet has moved down in its exit. */
  exit?: number;
  /** Sets the `dragging` state. */
  dragging?: boolean;
  /** Sets the `closing` state. */
  closing?: boolean;
}

let releasing = false;

/**
 * Chromium keeps the start point of Tab at an element that was blurred, so a page where a sheet took and gave back focus
 * would not start its Tab run from the page edge. The first Tab key press moves the start point to the edge the key
 * goes from (the end for Shift+Tab), then the browser handles the key as on a fresh page (see `holdFocus`).
 */
export function releaseStartPoint(): void {
  if (releasing) return;
  releasing = true;
  const release = (event: KeyboardEvent): void => {
    if (event.key !== 'Tab') return;
    window.removeEventListener('keydown', release);
    releasing = false;
    const marker = document.createElement('span');
    marker.tabIndex = -1;
    if (event.shiftKey) document.body.append(marker);
    else document.body.prepend(marker);
    marker.focus({ preventScroll: true });
    // Firefox moves the start point when the marker goes: it stays until the key's own focus move is done.
    setTimeout(() => marker.remove());
  };
  // The bubble phase of the window: after `holdFocus` (a capture listener of the document) did its own move on the same key.
  window.addEventListener('keydown', release);
}

/**
 * The modal layer of a preview: the dialog opens as a plain (non-modal) dialog inside the frame, with no top layer,
 * no scroll lock and no stack. It answers what the sheet and its base ask of a layer.
 */
class PreviewLayer {
  open = false;
  returnValue = '';
  /** A frame is never modal, so there is nothing to swap for an `undimmed-detent`. */
  readonly modal = true;
  readonly #sheet: GlassSheetPreview;

  constructor(sheet: GlassSheetPreview) {
    this.#sheet = sheet;
  }

  setModal(): void {}

  async show(): Promise<boolean> {
    const dialog = this.#sheet.dialog();
    if (!dialog) return false;
    if (!dialog.open) dialog.show();
    this.open = true;
    return true;
  }

  async close(value?: string): Promise<void> {
    if (!this.open) return;
    this.open = false;
    if (value !== undefined) this.returnValue = value;
    this.#sheet.dialog()?.close();
    this.#sheet.dispatchEvent(new Event('close'));
  }

  async requestClose(value?: string): Promise<boolean> {
    if (!this.open) return true;
    const cancel = new Event('cancel', { cancelable: true });
    this.#sheet.dispatchEvent(cancel);
    if (cancel.defaultPrevented) return false;
    await this.close(value);
    return true;
  }
}

/**
 * `glass-sheet-preview`: the sheet inside a 390 by 844 frame, for the stories. It draws the same shadow DOM as the sheet,
 * opens non-modal in the frame and measures its room from the frame, not from the window. A story can hold it in a
 * state (a drag, a pull, an exit, the on-screen keyboard) with {@link GlassSheetPreview.hold}.
 *
 * @tagname glass-sheet-preview
 * @attr {number} keyboard-inset - The height (px) of a fake on-screen keyboard at the bottom of the frame.
 */
export class GlassSheetPreview extends GlassSheet {
  static override tagName = 'glass-sheet-preview';

  static override styles: CSSResultGroup = [
    GlassSheet.styles,
    css`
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
    `,
  ];

  static override properties = {
    keyboardInset: { type: Number, attribute: 'keyboard-inset' },
  };

  /** The fake keyboard height in px. */
  declare keyboardInset: number;

  #viewport = Object.assign(new EventTarget(), { height: FRAME_HEIGHT, offsetTop: 0 });

  constructor() {
    super();
    this.keyboardInset = 0;
    // The sheet asks its layer; a preview has its own (there is no modal in a frame).
    (this as unknown as { modalLayer: ModalController }).modalLayer = new PreviewLayer(this) as unknown as ModalController;
  }

  /** The dialog of the sheet, for the layer. */
  dialog(): HTMLDialogElement | null {
    return this.renderRoot.querySelector('dialog');
  }

  /**
   * A sheet in a frame takes no focus: the page has many of them, and the keyboard run of the stories starts from the
   * start of the page. The sheet takes the initial focus when it opens (like a modal does); this gives it back.
   */
  protected override didOpen(): void {
    super.didOpen();
    const inside = (document.activeElement && this.contains(document.activeElement) ? document.activeElement : this.shadowRoot?.activeElement) as HTMLElement | null;
    if (!inside) return;
    inside.blur();
    releaseStartPoint();
  }

  protected override measureRoom(): SheetRoom {
    this.#viewport.height = FRAME_HEIGHT - this.keyboardInset;
    return { height: FRAME_HEIGHT, compact: false, keyboard: { innerHeight: FRAME_HEIGHT, visualViewport: this.#viewport } };
  }

  protected override render(): TemplateResult {
    return html`<div class="behind" aria-hidden="true"></div>${super.render()}`;
  }

  /**
   * Holds the sheet in a state for a screenshot. It waits until the sheet has opened and laid out, then writes the
   * values the styles read, which is what a real drag or exit writes frame by frame.
   */
  async hold(state: HeldSheet): Promise<void> {
    await this.updateComplete;
    // The sheet opens in its own task and lays out before the next paint.
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const dialog = this.dialog();
    if (!dialog) return;
    if (state.height !== undefined) dialog.style.setProperty('--glass-sheet-height', String(state.height));
    if (state.pull !== undefined) dialog.style.setProperty('--glass-sheet-offset', String(state.pull));
    if (state.exit !== undefined) dialog.style.setProperty('translate', `0 ${state.exit}px`);
    if (state.dragging !== undefined) this.setCustomState('dragging', state.dragging);
    if (state.closing !== undefined) this.setCustomState('closing', state.closing);
  }
}
