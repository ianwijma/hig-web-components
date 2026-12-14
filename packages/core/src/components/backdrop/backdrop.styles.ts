import { css } from 'lit';

export const backdropStyles = css`
  :host {
    display: block;
    position: relative;
    overflow: hidden;
  }
  .fill,
  .media,
  canvas.live,
  ::slotted(img),
  ::slotted(video),
  ::slotted(canvas) {
    position: absolute;
    inset: 0;
    inline-size: 100%;
    block-size: 100%;
  }
  .media,
  ::slotted(img),
  ::slotted(video),
  ::slotted(canvas) {
    object-fit: cover;
  }
  ::slotted(:not(img, video, canvas)) {
    position: relative;
  }
`;
