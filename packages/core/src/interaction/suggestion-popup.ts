import { css, html, type TemplateResult } from 'lit';
import { define } from '../define';
import { GlassSurface } from '../components/surface/surface';
import { GlassElement } from '../glass-element';
import { PopoverController, popoverStyles } from '../overlay/popover';

/** Tag of the popup that {@link SuggestionListController} draws. It is internal: it has no manifest entry and no wrapper. */
export const SUGGESTION_POPUP_TAG = 'glass-suggestion-popup';

/**
 * The popup of a suggestion list (S25): a manual popover in the top layer, anchored under the field, with a glass surface
 * that holds the slotted list. Internal helper of {@link SuggestionListController}; it has no `tagName` on purpose, so the
 * manifest and the wrappers do not list it. The controller registers it on first use.
 *
 * The listbox and its options are light children of the popup, drawn by the field into its own shadow root. That keeps the
 * input and the options in one tree, so `aria-activedescendant` and `aria-controls` (element reflection) can point at them.
 *
 * It is always a popover, never the bottom sheet of a narrow window: a suggestion list belongs next to its input.
 */
export class GlassSuggestionPopup extends GlassElement {
  /**
   * The tag, for `define()`. A getter and no `@tagname`, so the manifest does not list the popup and no wrapper is made.
   * @internal
   */
  static get tagName(): string {
    return SUGGESTION_POPUP_TAG;
  }

  /** @internal The elements the template uses. `define(GlassSuggestionPopup)` registers them first (G26-e). */
  static dependencies = [GlassSurface];

  static override styles = [
    popoverStyles,
    css`
      :host {
        margin: 0;
        padding: 0;
        border: 0;
        overflow: visible;
        background: transparent;
        color: inherit;
        /* At least as wide as the field it opens under. */
        min-inline-size: anchor-size(width);
      }
      :host([data-glass-presentation='popover'][data-glass-anchored]) {
        border-radius: var(--glass-radius-menu);
      }
      glass-surface {
        display: block;
      }
    `,
  ];

  /** The popover layer. Not named `popover`: that is the native IDL attribute of every element. */
  readonly layer = new PopoverController(this, { mode: 'manual', placement: 'bottom' });

  override connectedCallback(): void {
    super.connectedCallback();
    // Runs after the controller's own `beforetoggle` listener (its `hostConnected` ran in `super`), so it has the last word.
    this.addEventListener('beforetoggle', this.#keepPopover);
  }

  override disconnectedCallback(): void {
    this.removeEventListener('beforetoggle', this.#keepPopover);
    super.disconnectedCallback();
  }

  readonly #keepPopover = (): void => {
    this.setAttribute('data-glass-presentation', 'popover');
  };

  protected override render(): TemplateResult {
    return html`<glass-surface part="surface" radius="menu"><slot></slot></glass-surface>`;
  }
}

/** Registers the popup and the surface it draws, once. Called when a suggestion list connects, never at load (D: Q24). */
export function defineSuggestionPopup(): void {
  define(GlassSuggestionPopup);
}
