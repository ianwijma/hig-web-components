import { css } from 'lit';

/**
 * Styles of `glass-context-menu` on top of the menu styles: the width, and the preview lift of `context-menu="apple"` (S19-6).
 *
 * Width: iOS is 250 wide (kit, S19), a menu is not narrower than the macOS minimum of 184 (S10-e). Both come from the
 * `context-menu-width` token.
 *
 * Dim and blur: the `::backdrop` of the menu popover while the state `lifted` is set. The UA gives a popover backdrop
 * `pointer-events: none`, so a click on the dimmed page reaches the page and the browser's light dismiss closes the menu. The dim is
 * the kit colour (`--glass-color-context-scrim`, #000 at 0.23, hig/10:234). The blur has no kit value: PROVISIONAL, the large G8a
 * material blur. It fades with the fade tokens (so `motion="none"` jumps) and with the menu on close, because the backdrop lives as
 * long as the menu stays in the top layer.
 *
 * Preview: a `popover="manual"` box in the shadow root, shown after the menu so it is above the backdrop. The component writes its
 * place and size as custom properties; the insets are logical (the inline start is the right edge in right-to-left text). Radius from
 * the `context-preview` token, shadow `drop x0 y0 blur32 #000 / 0.2` (hig/10:233, no token yet: PROVISIONAL inline).
 */
export const contextMenuStyles = css`
  :host {
    min-inline-size: var(--glass-size-context-menu-width);
  }
  :host(:state(platform-ios)) {
    inline-size: var(--glass-size-context-menu-width);
  }

  :host(:state(lifted))::backdrop {
    background: var(--glass-color-context-scrim);
    -webkit-backdrop-filter: blur(var(--glass-material-blur-large));
    backdrop-filter: blur(var(--glass-material-blur-large));
    opacity: 0;
    transition: opacity var(--glass-motion-fade-duration) var(--glass-motion-fade-easing);
  }
  :host(:state(lifted):popover-open)::backdrop {
    opacity: 1;
  }
  @starting-style {
    :host(:state(lifted):popover-open)::backdrop {
      opacity: 0;
    }
  }
  /* Reduce Transparency: the dim stays, the blur goes. */
  :host(:state(lifted):state(reduced-transparency))::backdrop {
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }

  .preview {
    position: fixed;
    inset: auto;
    inset-block-start: var(--_glass-preview-block-start, 0);
    inset-inline-start: var(--_glass-preview-inline-start, 0);
    inline-size: var(--_glass-preview-inline-size, auto);
    block-size: var(--_glass-preview-block-size, auto);
    box-sizing: border-box;
    margin: 0;
    padding: 0;
    border: 0;
    overflow: hidden;
    background: transparent;
    color: inherit;
    border-radius: var(--glass-radius-context-preview);
    /* glass-allow-value: kit shadow of the context menu preview (hig/10:233, drop x0 y0 blur32 #000 / 0.2); no shadow token for it yet */
    box-shadow: 0 0 32px rgb(0 0 0 / 0.2);
    pointer-events: none;
  }
  .preview ::slotted(*) {
    box-sizing: border-box;
    margin: 0;
  }

  /* Forced colours: no dim and no blur (the system colours stay readable); the preview gets an outline. */
  @media (forced-colors: active) {
    :host(:state(lifted))::backdrop {
      background: none;
      -webkit-backdrop-filter: none;
      backdrop-filter: none;
    }
    .preview {
      /* glass-allow-value: the forced-colours outline is one device pixel line, like a native border */
      border: 1px solid CanvasText;
      background: Canvas;
      box-shadow: none;
    }
  }
`;
