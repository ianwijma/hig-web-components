// Storybook only. Never import this from `packages/*/src`.
// An action sheet and an activity view that sit in a frame, so many can be shown side by side (like alert-preview.ts).
import { css, html, type TemplateResult } from 'lit';
import type { ModalController } from '../../packages/core/src/overlay/modal';
import { GlassActionSheet } from '../../packages/core/src/components/action-sheet/action-sheet';
import { GlassActivityView } from '../../packages/core/src/components/activity-view/activity-view';
import { releaseStartPoint } from './sheet-preview';

/** What the layer needs of a preview. */
export interface Framed extends HTMLElement {
  dialog(): HTMLDialogElement | null;
}

/**
 * The modal layer of a preview: the dialog opens as a plain (non-modal) dialog inside the frame, with no top layer,
 * no scroll lock and no stack. It answers what the dialog base asks of a layer.
 */
export class PreviewLayer {
  open = false;
  returnValue = '';
  readonly modal = true;
  readonly #host: Framed;

  constructor(host: Framed) {
    this.#host = host;
  }

  setModal(): void {}

  raise(): void {}

  async show(): Promise<boolean> {
    const dialog = this.#host.dialog();
    if (!dialog) return false;
    if (!dialog.open) dialog.show();
    this.open = true;
    return true;
  }

  async close(value?: string): Promise<void> {
    if (!this.open) return;
    this.open = false;
    if (value !== undefined) this.returnValue = value;
    this.#host.dialog()?.close();
    this.#host.dispatchEvent(new Event('close'));
  }

  async requestClose(value?: string): Promise<boolean> {
    if (!this.open) return true;
    const cancel = new Event('cancel', { cancelable: true });
    this.#host.dispatchEvent(cancel);
    if (cancel.defaultPrevented) return false;
    await this.close(value);
    return true;
  }
}

/** The frame (360 wide), what is behind the dialog, and the source an anchored dialog points at (`source-at` moves it). */
export const frameStyles = css`
  :host {
    display: block;
    position: relative;
    flex: none;
    inline-size: 360px; /* glass-allow-value: story frame */
    block-size: 440px; /* glass-allow-value: story frame */
    overflow: hidden;
    /* A fixed dialog is placed against the frame. */
    contain: layout paint;
    /* Square corners: inside a rounded clip Chromium does not clip the backdrop blur to the arrow of the glass. */
    outline: 1px solid var(--glass-color-fill);
    background: var(--glass-color-background);
    color: var(--glass-color-label);
  }
  :host([glass-level='clear']) {
    background: none;
  }
  .behind,
  .dim {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .behind {
    background:
      radial-gradient(circle at 20% 15%, var(--glass-color-pink) 0 70px, transparent 71px),
      radial-gradient(circle at 80% 40%, var(--glass-color-yellow) 0 90px, transparent 91px),
      radial-gradient(circle at 30% 80%, var(--glass-color-blue) 0 100px, transparent 101px);
  }
  :host(:not(:state(placement-anchored))) .dim {
    background: var(--glass-color-scrim);
  }
  .source {
    display: none;
    position: absolute;
    inset-block-start: 12px;
    inset-inline-start: 158px;
    inline-size: 44px;
    block-size: 32px;
    border-radius: 16px;
    background: var(--glass-color-accent-solid);
  }
  :host(:state(placement-anchored)) .source {
    display: block;
  }
  :host([source-at='bottom']) .source {
    inset-block: auto 12px;
  }
  :host([source-at='end']) .source {
    inset-inline: auto 12px;
  }
`;

export function frame(content: TemplateResult): TemplateResult {
  return html`<div class="behind" aria-hidden="true"></div><div class="dim" aria-hidden="true"></div><div class="source" aria-hidden="true"></div>${content}`;
}

/** A dialog in a frame takes no focus: the page has many of them, and the keyboard run of the stories starts from the start of the page. */
export function dropFocus(host: HTMLElement): void {
  const inside = (document.activeElement && host.contains(document.activeElement) ? document.activeElement : host.shadowRoot?.activeElement) as HTMLElement | null;
  if (!inside) return;
  inside.blur();
  releaseStartPoint();
}

/** Shows the source (it is hidden without the anchored place) so it has a box to point at. */
function frameSource(root: ParentNode): HTMLElement {
  const source = root.querySelector<HTMLElement>('.source')!;
  source.style.display = 'block';
  requestAnimationFrame(() => source.style.removeProperty('display'));
  return source;
}

/**
 * `glass-action-sheet-preview`: the action sheet inside a frame, for the stories. The same shadow DOM, opened non-modal in the frame.
 *
 * @tagname glass-action-sheet-preview
 */
export class GlassActionSheetPreview extends GlassActionSheet {
  static override tagName = 'glass-action-sheet-preview';
  static override styles = [GlassActionSheet.styles, frameStyles];

  constructor() {
    super();
    (this as unknown as { modalLayer: ModalController }).modalLayer = new PreviewLayer(this) as unknown as ModalController;
  }

  dialog(): HTMLDialogElement | null {
    return this.renderRoot.querySelector('dialog');
  }

  override show(): Promise<boolean> {
    return super.show(frameSource(this.renderRoot));
  }

  protected override placementRoom(): DOMRectReadOnly {
    return this.getBoundingClientRect();
  }

  protected override didOpen(): void {
    super.didOpen();
    dropFocus(this);
  }

  protected override render(): TemplateResult {
    return frame(super.render());
  }
}

/**
 * `glass-activity-view-preview`: the library's share sheet inside a frame, for the stories. It never calls the browser's share.
 *
 * @tagname glass-activity-view-preview
 */
export class GlassActivityViewPreview extends GlassActivityView {
  static override tagName = 'glass-activity-view-preview';
  static override styles = [GlassActivityView.styles, frameStyles];

  constructor() {
    super();
    (this as unknown as { modalLayer: ModalController }).modalLayer = new PreviewLayer(this) as unknown as ModalController;
  }

  dialog(): HTMLDialogElement | null {
    return this.renderRoot.querySelector('dialog');
  }

  override show(): Promise<boolean> {
    return super.show(frameSource(this.renderRoot));
  }

  protected override placementRoom(): DOMRectReadOnly {
    return this.getBoundingClientRect();
  }

  protected override didOpen(): void {
    super.didOpen();
    dropFocus(this);
  }

  protected override render(): TemplateResult {
    return frame(super.render());
  }
}

/** One labelled frame of a story. */
export interface DialogFrame {
  name: string;
  attributes?: Record<string, string | boolean>;
  /** The slotted content. */
  content: string;
  /** Runs before the element is added (properties). */
  prepare?: (element: HTMLElement) => void;
}

/**
 * A page of frames. `data-holding` marks it until every dialog has opened and stands still; tests wait for it. A setting of a frame goes on its
 * glass buttons too: they belong to the page, not to the dialog. `media` makes the page dark in both schemes, for the clear level: it is for
 * media (HIG), and its text is light.
 */
export function dialogFrames(tag: string, frames: readonly DialogFrame[], media = false): HTMLElement {
  const root = document.createElement('div');
  root.className = 'glass-story';
  const colours = media ? 'background: #2c2c2e; color: #fff;' : 'background: var(--glass-color-background); color: var(--glass-color-label);';
  root.setAttribute('style', `display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start; padding: 24px; ${colours}`);
  root.dataset.holding = '';
  const opened = frames.map(async (item) => {
    const cell = document.createElement('figure');
    cell.setAttribute('style', 'margin: 0; display: flex; flex-direction: column; gap: 8px');
    const caption = document.createElement('figcaption');
    caption.className = 'glass-story-label';
    if (media) caption.style.color = 'inherit';
    caption.textContent = item.name;
    const element = document.createElement(tag) as GlassActionSheetPreview;
    // `motion="none"`: the first frame is the final one, so a picture does not depend on timing.
    const attributes = { open: true, motion: 'none', share: 'apple', ...item.attributes };
    for (const [name, value] of Object.entries(attributes)) {
      if (value !== false) element.setAttribute(name, value === true ? '' : value);
    }
    element.innerHTML = item.content;
    for (const button of element.querySelectorAll('glass-button')) {
      for (const name of ['platform', 'renderer', 'glass-level', 'accent']) {
        const value = (item.attributes ?? {})[name];
        if (typeof value === 'string') button.setAttribute(name, value);
      }
    }
    item.prepare?.(element);
    cell.append(caption, element);
    root.append(cell);
    await element.updateComplete;
  });
  void Promise.all(opened).then(async () => {
    for (let i = 0; i < 6; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
    root.removeAttribute('data-holding');
  });
  return root;
}
