import { css } from 'lit';

/** Styles of `glass-hud-panel` (S22): the glass surface as the box of the panel. The layout is in `GlassPanelBase`. */
export const hudPanelStyles = css`
  /* The surface takes its corner from a radius name; this one stands for the panel radius here. */
  .surface {
    --glass-radius-sheet: var(--_radius);
    --glass-material-shadow: var(--_shadow);
  }
  .surface::part(content) {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-block-size: 0;
  }
`;
