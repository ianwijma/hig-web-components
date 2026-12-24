import { html, nothing, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { announce } from '../../a11y/announce';
import { GlassAnchoredDialogBase, type GlassDialogPlacement } from '../../bases/anchored-dialog-base';
import { devWarn } from '../../config/dev';
import { resolveSetting } from '../../config/resolve';
import { tablerCopy, tablerDownload, tablerMail, tablerMessage, tablerX } from '../../icons/tabler';
import type { TablerIconData } from '../../icons/types';
import { isBlocked, prepareButton, slottedElements, valueOf } from '../../interaction/choice-buttons';
import { DEFAULT_ACTIVITY_LABELS, DEFAULT_CLOSE_LABEL, DEFAULT_COPY_ERROR_LABEL, DEFAULT_SHARE_LABEL } from '../../locale/strings';
import { GlassCollection } from '../collection/collection';
import { GlassCollectionItem } from '../collection-item/collection-item';
import { GlassIconButton } from '../icon-button/icon-button';
import { GlassSurface } from '../surface/surface';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { activityViewStyles } from './activity-view.styles';

/** How the library's own share sheet is shown (`presentation` attribute). */
export type GlassActivityPresentation = 'auto' | 'sheet' | 'popover' | 'menu';

const PRESENTATIONS: readonly GlassActivityPresentation[] = ['auto', 'sheet', 'popover', 'menu'];

/** A built-in activity of the library's own sheet. */
type ActivityId = keyof typeof DEFAULT_ACTIVITY_LABELS;

/** One built-in activity, ready to draw. */
interface Activity {
  readonly id: ActivityId;
  readonly label: string;
  readonly icon: TablerIconData;
}

/** The `returnValue` after the share sheet of the system shared the content. */
const WEB_SHARE_VALUE = 'web-share';

/** How long (ms) the object URL of a saved file stays: the browser reads it after the click. */
const SAVE_URL_LIFETIME = 60_000;

/**
 * An activity view (S21, C4-18): shares a link, a text or files. It opens the share sheet of the system through the Web Share API first, and has
 * a share sheet of its own for a browser without it, or for an app that wants the Apple look everywhere.
 *
 * - **Which sheet.** The `share` setting (component, `glass-config` area, `configure()`, default) decides. `web-share` (default) calls
 *   `navigator.share()`. The library's sheet opens instead when the browser has no Web Share, cannot share this content
 *   (`navigator.canShare()`), or refuses the call (no user action, a permissions policy). A share the user cancels does not open a second
 *   sheet. `apple` always opens the library's sheet.
 * - **Opening.** `show()`, `open`, or `<button commandfor="id" command="--show">`. The browser only shares from a user action, so open it from
 *   a click. `show()` calls `navigator.share()` in the same task.
 * - **What is shared.** `heading` (the title), `text`, `url` (relative addresses are resolved against the page) and the `files` property.
 * - **Result.** The host fires the native `close` in both cases. `returnValue` is `web-share` when the system shared it, the name of the
 *   built-in activity (`copy`, `mail`, `message`, `save`), the value of an app action, or empty when the user cancelled. While the
 *   system sheet is open, `open` is `true`; it cannot be closed from code, and it sends no `cancel`, `beforetoggle` or `toggle`.
 * - **The library's sheet.** A modal native `<dialog>` on a `glass-surface` (see {@link GlassDialogBase}). A web page cannot list the apps of the
 *   system, so it offers what a page can do: copy, mail (`mailto:`), message (`sms:`), and save when there are files. `exclude`
 *   leaves some out (Apple's `excludedActivityTypes`). The default slot takes the app's own actions: a `<button>` (or `glass-button`)
 *   per action, with an icon and a verb. A click fires its native `click` and closes the sheet with its `value` (else its text);
 *   `preventDefault()` keeps the sheet open.
 * - **Presentation.** `presentation="auto"` (default) follows Apple: on iOS a sheet at the bottom edge in compact width and a popover at its
 *   source in regular width; on macOS, which has no activity view, a share menu at the source. `sheet`, `popover` and `menu` force one.
 *   The source is the `commandfor` button, the argument of `show(button)`, or the `source` property; without one it is centred.
 * - **Keyboard.** The built-in activities are a `glass-collection` (one Tab stop, arrow keys, Enter); in the menu they are buttons. Focus starts
 *   on the first activity and returns to the opener. Esc and a tap outside ask to close (`cancel`, cancelable).
 * - **Names.** The dialog is named by `label` (default `Share`) and the heading; `aria-label` and `aria-labelledby` on the host win.
 *
 * @example
 * // <button commandfor="s" command="--show">Share</button>
 * // <glass-activity-view id="s" heading="Lake trip" url="/trips/lake">
 * //   <button value="pin">Pin trip</button>
 * // </glass-activity-view>
 *
 * @tagname glass-activity-view
 *
 * @slot - The app's own actions in the library's sheet: `<button>` or `glass-button`.
 * @slot preview - A small picture of what is shared (an `<img>` or a `glass-app-icon`), at the start of the header.
 *
 * @csspart surface - The `glass-surface` that is the body of the sheet.
 * @csspart body - The padded box inside the surface. It scrolls when the window is too low.
 * @csspart header - The row with the preview, the heading and the close button. Not in the menu.
 * @csspart heading - The heading.
 * @csspart detail - The host name of the link, else the text.
 * @csspart close - The close button (a `glass-icon-button`).
 * @csspart activities - The row of built-in activities (a `glass-collection`).
 * @csspart error - The line that says a copy failed.
 * @csspart list - The list of the app's actions. In the menu it holds the built-in activities too.
 *
 * @cssstate menu - The library's sheet is drawn as a share menu (macOS).
 *
 * @attr {'web-share' | 'apple'} share - Which share sheet opens (setting). Default `web-share`.
 * @attr {'any' | 'closerequest' | 'none'} closedby - Who may close the library's sheet besides a choice. Default `any`: Esc and a tap outside.
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Glass method of the body (setting).
 * @attr {string} glass-level - See-through level of the body (setting).
 * @attr {'auto' | 'ios' | 'macos'} platform - Platform look (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 */
export class GlassActivityView extends GlassAnchoredDialogBase {
  static tagName = 'glass-activity-view';

  /** @internal The elements the template uses. `define(GlassActivityView)` registers them first (G26-e). */
  static dependencies = [GlassSurface, GlassCollection, GlassCollectionItem, GlassIconButton, GlassTablerIcon];

  static override styles: CSSResultGroup = [GlassAnchoredDialogBase.styles, activityViewStyles];

  /** The title of what is shared. Not `title`: that is a global HTML attribute. */
  @property()
  accessor heading = '';

  /** The text that is shared. */
  @property()
  accessor text = '';

  /** The link that is shared. A relative address is resolved against the page. */
  @property()
  accessor url = '';

  /** The files that are shared. */
  @property({ attribute: false })
  accessor files: readonly File[] = [];

  /** Built-in activities to leave out of the library's sheet, separated by spaces: `copy`, `mail`, `message`, `save`. */
  @property()
  accessor exclude = '';

  /** How the library's sheet is shown: `auto` (by platform and width), `sheet`, `popover` or `menu`. */
  @property({ reflect: true })
  accessor presentation: GlassActivityPresentation = 'auto';

  /** The accessible name of the library's sheet. Default `Share`. */
  @property()
  accessor label = '';

  /** The accessible name of the close button. Default `Close`. */
  @property({ attribute: 'close-label' })
  accessor closeLabel = '';

  /** The label of the copy activity. Default `Copy`. */
  @property({ attribute: 'copy-label' })
  accessor copyLabel = '';

  /** What the sheet shows and announces when the browser refuses to copy. Default `Could not copy`. */
  @property({ attribute: 'copy-error-label' })
  accessor copyErrorLabel = '';

  /** The label of the mail activity. Default `Mail`. */
  @property({ attribute: 'mail-label' })
  accessor mailLabel = '';

  /** The label of the message activity. Default `Message`. */
  @property({ attribute: 'message-label' })
  accessor messageLabel = '';

  /** The label of the save activity (only with `files`). Default `Save`. */
  @property({ attribute: 'save-label' })
  accessor saveLabel = '';

  /** The system's share sheet is open: what `show()` returned for it. */
  #sharing: Promise<boolean> | null = null;
  /** What the `close` event of a system share says. */
  #shared: string | null = null;
  #menu = false;
  #hasPreview = false;
  /** The last copy of this open failed: the sheet says so. */
  #failed = false;
  /** Counts the opens, so a copy that ends after its sheet closed says nothing. */
  #session = 0;

  constructor() {
    super();
    this.addEventListener('click', this.#onClick);
    // The base reads the value of the dialog on `close`, and a system share has no dialog: put it back before the app's listeners run
    // (in the capture phase, after the listener of the base and before one that was there when the element upgraded).
    this.addEventListener(
      'close',
      (event) => {
        if (event.target === this && this.#shared !== null) this.returnValue = this.#shared;
      },
      { capture: true },
    );
  }

  // Which sheet

  /**
   * Shares: opens the share sheet of the system, or the library's own (the `share` setting). Resolves `true` when the user saw one
   * of them (for the system's sheet: after it closed), `false` when nothing opened.
   *
   * @param source - The element the library's popover or menu points at. Default: the `commandfor` button, else the `source` property.
   */
  override show(source?: Element): Promise<boolean> {
    // Taken here: a share by the system does not reach the base, and its button must not be the source of a later open.
    const from = this.takeSource(source);
    if (this.#sharing) return this.#sharing;
    if (this.modalLayer.open || resolveSetting(this, 'share') !== 'web-share') return super.show(from);
    const data = this.#shareData();
    if (typeof navigator.share !== 'function' || navigator.canShare?.(data) === false) return super.show(from);
    // The call is made here, in the task of the click: the browser asks for a user action.
    let call: Promise<void>;
    try {
      call = navigator.share(data);
    } catch (error) {
      call = Promise.reject(error);
    }
    this.#sharing = this.#share(call, from);
    return this.#sharing;
  }

  async #share(call: Promise<void>, source: Element | undefined): Promise<boolean> {
    this.open = true;
    let result = WEB_SHARE_VALUE;
    try {
      await call;
    } catch (error) {
      const name = error instanceof Error || error instanceof DOMException ? error.name : '';
      // Another share is still open: a second sheet over it helps nobody.
      if (name === 'InvalidStateError') {
        this.#sharing = null;
        this.open = false;
        return false;
      }
      if (name !== 'AbortError') {
        this.#sharing = null;
        return this.isConnected ? super.show(source) : false;
      }
      result = '';
    }
    this.#sharing = null;
    this.open = false;
    // Like a dialog that is removed while it is open: no event.
    if (!this.isConnected) return true;
    this.#shared = result;
    this.dispatchEvent(new Event('close'));
    this.#shared = null;
    return true;
  }

  #href(): string {
    if (this.url.trim() === '') return '';
    return URL.canParse(this.url, document.baseURI) ? new URL(this.url, document.baseURI).href : this.url;
  }

  /** Only what is set: an empty member is not the same as none. */
  #shareData(): ShareData {
    const data: ShareData = {};
    if (this.heading) data.title = this.heading;
    if (this.text) data.text = this.text;
    const url = this.#href();
    if (url) data.url = url;
    if (this.files.length > 0) data.files = [...this.files];
    return data;
  }

  // The library's sheet

  protected override resolvePlacement(): GlassDialogPlacement {
    const wanted = PRESENTATIONS.includes(this.presentation) ? this.presentation : 'auto';
    const auto = this.resolvedPlatform === 'macos' ? 'menu' : this.isCompact() ? 'sheet' : 'popover';
    const presentation = wanted === 'auto' ? auto : wanted;
    if (this.#menu !== (presentation === 'menu')) {
      this.#menu = presentation === 'menu';
      this.requestUpdate();
    }
    return presentation === 'sheet' ? 'bottom' : 'anchored';
  }

  protected override drawsTail(): boolean {
    return !this.#menu;
  }

  protected override tailRadiusToken(): string {
    return '--glass-radius-popover';
  }

  /** The built-in activities that make sense for the content, without the excluded ones. */
  #activities(): Activity[] {
    const words = this.text !== '' || this.url !== '';
    const excluded = this.exclude.split(/\s+/);
    const all: Array<Activity & { shown: boolean }> = [
      { id: 'copy', label: this.copyLabel || DEFAULT_ACTIVITY_LABELS.copy, icon: tablerCopy, shown: words },
      { id: 'mail', label: this.mailLabel || DEFAULT_ACTIVITY_LABELS.mail, icon: tablerMail, shown: words },
      { id: 'message', label: this.messageLabel || DEFAULT_ACTIVITY_LABELS.message, icon: tablerMessage, shown: words },
      { id: 'save', label: this.saveLabel || DEFAULT_ACTIVITY_LABELS.save, icon: tablerDownload, shown: this.files.length > 0 },
    ];
    return all.filter(({ id, shown }) => shown && !excluded.includes(id));
  }

  /** Under the heading: where the link goes, else the text, else the names of the files. */
  #detail(): string {
    const href = this.#href();
    if (href) return URL.canParse(href) ? new URL(href).host || href : href;
    return this.text || this.files.map((file) => file.name).join(', ');
  }

  protected override renderDialog(): TemplateResult {
    const activities = this.#activities();
    const label = this.label || DEFAULT_SHARE_LABEL;
    const radius = this.#menu ? 'menu' : this.placement === 'bottom' ? 'sheet' : 'popover';
    return html`<glass-surface part="surface" class="surface" .radius=${radius} data-tail-side=${this.tail?.side ?? nothing} .tail=${this.tail}>
      <div class="body" part="body">
        <span class="name" hidden>${label}</span>
        <div class="header" part="header" ?hidden=${this.#menu}>
          <div class="preview ${this.#hasPreview ? 'filled' : ''}"><slot name="preview" @slotchange=${this.#onPreview}></slot></div>
          <div class="about">
            <div class="heading" part="heading">${this.heading || label}</div>
            <div class="detail" part="detail">${this.#detail()}</div>
          </div>
          <glass-icon-button
            class="close"
            part="close"
            type="button"
            label=${this.closeLabel || DEFAULT_CLOSE_LABEL}
            .icon=${tablerX}
            @click=${() => void this.requestClose()}
          ></glass-icon-button>
        </div>
        ${!this.#menu && activities.length > 0
          ? html`<glass-collection class="activities" part="activities" layout="row" label=${label}
              >${activities.map(
                ({ id, label: name, icon }) =>
                  html`<glass-collection-item value=${id} @click=${() => void this.#choose(id)}
                    ><div class="activity"
                      ><span class="tile"><glass-tabler-icon .icon=${icon} aria-hidden="true"></glass-tabler-icon></span><span>${name}</span></div
                    ></glass-collection-item
                  >`,
              )}</glass-collection
            >`
          : nothing}
        ${this.#failed ? html`<div class="error" part="error">${this.copyErrorLabel || DEFAULT_COPY_ERROR_LABEL}</div>` : nothing}
        <div class="list" part="list">
          ${this.#menu
            ? activities.map(
                ({ id, label: name, icon }) =>
                  html`<button class="row" type="button" @click=${() => void this.#choose(id)}
                    ><glass-tabler-icon .icon=${icon} aria-hidden="true"></glass-tabler-icon>${name}</button
                  >`,
              )
            : nothing}
          <slot @slotchange=${this.#prepare}></slot>
        </div>
      </div>
    </glass-surface>`;
  }

  /** "Share", and what is shared when it has a heading. */
  protected override dialogLabelElements(): readonly Element[] {
    const parts = [this.renderRoot?.querySelector('.name'), this.heading ? this.renderRoot?.querySelector('.heading') : null];
    return parts.filter((part): part is Element => part instanceof Element);
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('menu', this.#menu);
    if (changed.has('presentation') && !PRESENTATIONS.includes(this.presentation)) {
      devWarn(`Invalid presentation "${this.presentation}" on <glass-activity-view>. Use ${PRESENTATIONS.join(', ')}. It is "auto".`);
    }
  }

  readonly #onPreview = (event: Event): void => {
    this.#hasPreview = (event.target as HTMLSlotElement).assignedElements().length > 0;
    this.requestUpdate();
  };

  #actions(): HTMLElement[] {
    return slottedElements(this.renderRoot?.querySelector<HTMLSlotElement>('slot:not([name])'));
  }

  readonly #prepare = (): void => {
    for (const button of this.#actions()) prepareButton(button);
  };

  protected override didClose(): void {
    super.didClose();
    this.#failed = false;
    this.requestUpdate();
  }

  protected override didOpen(): void {
    this.#session++;
    if (this.#failed) {
      this.#failed = false;
      this.requestUpdate();
    }
    this.#prepare();
    super.didOpen();
    const first = this.renderRoot.querySelector<HTMLElement>('glass-collection-item, .row') ?? this.#actions().find((button) => !isBlocked(button));
    if (!first) devWarn('<glass-activity-view> has nothing to share. Set url, text or files, or put actions in it.');
    (this.querySelector<HTMLElement>('[autofocus]') ?? first)?.focus({ preventScroll: true });
  }

  // Choosing

  /** A click on an action of the app closes the sheet with its value, unless the app prevented it. */
  readonly #onClick = (event: MouseEvent): void => {
    if (event.defaultPrevented || !this.modalLayer.open) return;
    const path = event.composedPath();
    const button = this.#actions().find((candidate) => path.includes(candidate));
    if (button && !isBlocked(button)) void this.close(valueOf(button));
  };

  async #choose(id: ActivityId): Promise<void> {
    if (!this.modalLayer.open) return;
    const words = [this.text, this.#href()].filter((part) => part !== '');
    switch (id) {
      case 'copy': {
        // A link is copied as the link alone, so it can be pasted in an address bar.
        const session = this.#session;
        const copied = await this.#copy(this.#href() || this.text);
        // Closed while the browser was copying (and perhaps opened again): the result is not about what is on screen now.
        if (!this.modalLayer.open || session !== this.#session) return;
        if (!copied) {
          // The sheet stays open and says so: the user can try again or pick something else.
          this.#failed = true;
          this.requestUpdate();
          announce(this.copyErrorLabel || DEFAULT_COPY_ERROR_LABEL, { politeness: 'assertive' });
          return;
        }
        break;
      }
      case 'mail':
        this.#launch(`mailto:?subject=${encodeURIComponent(this.heading)}&body=${encodeURIComponent(words.join('\n\n'))}`);
        break;
      case 'message':
        this.#launch(`sms:?&body=${encodeURIComponent(words.join(' '))}`);
        break;
      case 'save':
        for (const file of this.files) this.#save(file);
        break;
    }
    await this.close(id);
  }

  async #copy(value: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      // No clipboard API (a page without https) or no permission: the old way, from a field inside the modal (the page is inert).
      const field = document.createElement('textarea');
      field.value = value;
      field.readOnly = true;
      const active = (this.renderRoot as ShadowRoot).activeElement;
      this.renderRoot.querySelector('.name')?.after(field);
      field.select();
      const copied = document.execCommand('copy');
      field.remove();
      if (active instanceof HTMLElement) active.focus({ preventScroll: true });
      return copied;
    }
  }

  /** Follows an address through a link, so the browser hands `mailto:` and `sms:` to the app of the user. */
  #launch(href: string, download?: string): void {
    const link = document.createElement('a');
    link.href = href;
    if (download !== undefined) link.download = download;
    link.hidden = true;
    // Not a click of the user: the app does not hear it.
    link.addEventListener('click', (event) => event.stopPropagation());
    this.renderRoot.append(link);
    link.click();
    link.remove();
  }

  #save(file: File): void {
    const href = URL.createObjectURL(file);
    this.#launch(href, file.name);
    setTimeout(() => URL.revokeObjectURL(href), SAVE_URL_LIFETIME);
  }
}
