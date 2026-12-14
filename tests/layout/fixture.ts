// Bundled and loaded in a real browser by layout.test.ts.
import { css, html } from 'lit';
import {
  clearTitlebarInsets,
  configure,
  define,
  getWindowState,
  GlassElement,
  onTitlebarGeometryChange,
  onWindowStateChange,
  readInsets,
  readSizeClass,
  resetConfig,
  GlassConfig,
  setTitlebarInsets,
} from '../../packages/core/src/index';

export class GlassLayoutProbe extends GlassElement {
  static tagName = 'glass-layout-probe';

  static override styles = css`
    :host {
      display: block;
    }
    #box {
      position: absolute;
      padding-inline-start: 20px;
      inset-inline-start: 30px;
      inline-size: 10px;
      block-size: 10px;
    }
  `;

  get sizeClass() {
    return { horizontal: this.horizontalSizeClass, vertical: this.verticalSizeClass };
  }

  get insets() {
    return readInsets(this);
  }

  get states() {
    return [...this.internals.states].sort();
  }

  protected override render() {
    return html`<div id="box"></div>`;
  }
}

/** Records the calls of an onWindowStateChange hook. */
function recordWindowState() {
  const calls: { active: boolean; visible: boolean; fullscreen: boolean; type: string }[] = [];
  const off = onWindowStateChange((state, event) => calls.push({ ...state, type: event.type }));
  return { calls, off };
}

declare global {
  interface Window {
    GlassLayoutProbe: typeof GlassLayoutProbe;
    defineProbe: () => void;
    layoutApi: {
      readSizeClass: typeof readSizeClass;
      readInsets: typeof readInsets;
      setTitlebarInsets: typeof setTitlebarInsets;
      clearTitlebarInsets: typeof clearTitlebarInsets;
      onTitlebarGeometryChange: typeof onTitlebarGeometryChange;
      getWindowState: typeof getWindowState;
      recordWindowState: typeof recordWindowState;
      configure: typeof configure;
      resetConfig: typeof resetConfig;
    };
    defineConfig: () => void;
  }
}

window.GlassLayoutProbe = GlassLayoutProbe;
window.defineProbe = () => define(GlassLayoutProbe);
window.defineConfig = () => define(GlassConfig);
window.layoutApi = {
  readSizeClass,
  readInsets,
  setTitlebarInsets,
  clearTitlebarInsets,
  onTitlebarGeometryChange,
  getWindowState,
  recordWindowState,
  configure,
  resetConfig,
};
