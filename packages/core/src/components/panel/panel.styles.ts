import { css } from 'lit';

/** Styles of `glass-panel` (S22): the window fill, stroke and shadow of the macOS kit. The layout is in `GlassPanelBase`. */
export const panelStyles = css`
  .surface {
    position: relative;
    background: var(--glass-color-panel-background);
    box-shadow: var(--_shadow);
  }
  /* The stroke lies over the content, so a picture that fills the panel does not hide it. */
  .surface::after {
    content: '';
    position: absolute;
    inset: 0;
    border: var(--glass-width-separator) solid var(--glass-color-panel-stroke);
    border-radius: inherit;
    pointer-events: none;
  }
  :host(:state(more-contrast)) .surface::after {
    border-color: var(--glass-color-label);
  }
  @media (forced-colors: active) {
    .surface {
      background: Canvas;
      box-shadow: none;
    }
    .surface::after {
      display: none;
    }
  }
`;
