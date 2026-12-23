import { html, type CSSResultGroup, type TemplateResult } from 'lit';
import { GlassDialogBase } from '../../bases/dialog-base';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { fullScreenCoverStyles } from './full-screen-cover.styles';

/** The controls of the content that can take the initial focus. */
const FOCUSABLE = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [tabindex]:not([tabindex="-1"]), [contenteditable]:not([contenteditable="false"])';

/**
 * A full-screen cover (S20, C4-15): a modal dialog that fills the whole window and hides the page behind it, for a task that needs the
 * user's full attention (SwiftUI `fullScreenCover`, UIKit `.fullScreen` with `coverVertical`). It is a native `<dialog>` in the top layer
 * (see {@link GlassDialogBase}: `open`, `show()`, `close()`, `requestClose()`, `closedby`, `returnValue`, and the `cancel`, `close`,
 * `beforetoggle` and `toggle` events on the host). It is not glass: the body is opaque.
 *
 * - **Look.** The dialog covers the window (no radius, no shadow, no scrim). It has the system background colour and the label text
 *   colour, so light and dark mode follow the tokens. The content scrolls inside the cover and respects the safe area (notch, home
 *   indicator) as padding; each side can be changed with a custom property.
 * - **No drag.** The cover has no grabber and no interactive dismissal (like SwiftUI): the content brings its own close button, for
 *   example `<button commandfor="cover" command="--close">`.
 * - **Closing.** `closedby` defaults to `closerequest`: Esc and Android Back ask through the cancelable `cancel` event on the host, and a
 *   listener that calls `preventDefault()` keeps the cover open. `none` stops Esc too. There is nothing behind the cover to click.
 * - **Focus.** When it opens, focus goes to the `autofocus` element, else the first focusable element of the content, else the dialog.
 *   It stays inside while the cover is open (the page behind is inert and its scroll is locked) and returns to the opener afterwards.
 * - **Motion.** Enter slides up from the bottom edge, exit slides down, with a spring without bounce. Reduce Motion: enter and exit
 *   fade. `motion="none"` jumps.
 *
 * The cover has no control size and no title: the content brings its own toolbar. Name the dialog with `aria-label` or
 * `aria-labelledby`. A cover that is moved or removed while open lets go without events.
 *
 * @example
 * // <button commandfor="c" command="--show">Open</button>
 * // <glass-full-screen-cover id="c" aria-label="Camera">
 * //   <button commandfor="c" command="--close">Done</button>
 * // </glass-full-screen-cover>
 *
 * @tagname glass-full-screen-cover
 *
 * @slot - The content of the cover. It scrolls inside the cover.
 *
 * @csspart dialog - The native `<dialog>`. It fills the window and carries the background colour.
 * @csspart content - The scroll container of the content. It holds the safe-area padding.
 *
 * @cssstate closing - The exit motion runs.
 *
 * @attr {'any' | 'closerequest' | 'none'} closedby - Who may close the cover besides the code. Default `closerequest`: Esc and Back ask through `cancel`. `none` stops Esc.
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 *
 * @cssprop [--glass-full-screen-cover-padding-block-start] - Padding above the content. Default the top safe area (`--glass-space-safe-area-top`).
 * @cssprop [--glass-full-screen-cover-padding-block-end] - Padding below the content. Default the bottom safe area (`--glass-space-safe-area-bottom`).
 * @cssprop [--glass-full-screen-cover-padding-inline-start] - Padding at the start of the content. Default the safe area on that side.
 * @cssprop [--glass-full-screen-cover-padding-inline-end] - Padding at the end of the content. Default the safe area on that side.
 */
export class GlassFullScreenCover extends GlassDialogBase {
  static tagName = 'glass-full-screen-cover';

  static override styles: CSSResultGroup = [GlassDialogBase.styles, fullScreenCoverStyles];

  /** `enter` and `exit` slide with a spring without bounce (`coverVertical`). Reduce Motion makes both a fade. */
  static override motion: MotionMap = {
    enter: { token: 'spring.smooth', interruptible: true },
    exit: { token: 'spring.smooth', interruptible: true },
  };

  readonly #motion = new MotionController(this);

  get #dialogElement(): HTMLDialogElement | null {
    return ((this.renderRoot as ParentNode | undefined)?.querySelector('dialog') as HTMLDialogElement | null | undefined) ?? null;
  }

  protected override renderDialog(): TemplateResult {
    return html`<div part="content" class="content"><slot></slot></div>`;
  }

  protected override didOpen(): void {
    const dialog = this.#dialogElement;
    if (!dialog) return;
    this.setCustomState('closing', false);
    // A cover that was still leaving continues from where it is; a new one starts below the window.
    const leaving = this.#motion.isRunning('exit');
    this.#motion.track({ opacity: 1 }, { target: dialog });
    void this.#motion.run('enter', { y: 0 }, { target: dialog, from: leaving ? undefined : { y: this.#offscreen(dialog) } });
    this.#initialFocus(dialog);
  }

  protected override didClose(): void {
    this.setCustomState('closing', false);
    const dialog = this.#dialogElement;
    if (dialog) this.#motion.track({ y: 0, opacity: 1 }, { target: dialog });
  }

  protected override exitMotion(): Promise<unknown> {
    this.setCustomState('closing', true);
    const dialog = this.#dialogElement;
    if (!dialog) return Promise.resolve();
    return this.#motion.run('exit', { y: this.#offscreen(dialog) }, { target: dialog });
  }

  /** How far the dialog moves down from where it rests to be out of the window: its own height plus the gap above it. */
  #offscreen(dialog: HTMLElement): number {
    const rest = dialog.getBoundingClientRect().top - (this.#motion.current('y', dialog) ?? 0);
    return Math.max(0, rest) + dialog.offsetHeight;
  }

  /** The autofocus element, else the first focusable element of the content, else the dialog. */
  #initialFocus(dialog: HTMLDialogElement): void {
    let active: Element | null = document.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    // A control of the content (the autofocus one was chosen already) has it. Else the first control: the browser may have
    // taken the scroller of the content or nothing at all, which is not a place to start.
    if (active !== null && active !== document.body && this.contains(active)) return;
    const first = [...this.querySelectorAll<HTMLElement>(FOCUSABLE)].find((element) => !element.matches(':disabled') && !element.closest('[inert]'));
    (first ?? dialog).focus();
  }
}
