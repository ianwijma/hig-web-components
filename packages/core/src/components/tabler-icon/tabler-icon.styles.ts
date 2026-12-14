import { css } from 'lit';

export const tablerIconStyles = css`
  svg {
    display: block;
    inline-size: 100%;
    block-size: 100%;
    overflow: visible;
  }
  svg.outline {
    fill: none;
    stroke: currentColor;
    stroke-width: var(--glass-icon-stroke-width);
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  svg.filled {
    fill: currentColor;
    stroke: none;
  }
`;
