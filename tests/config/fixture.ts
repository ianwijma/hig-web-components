// Bundled and loaded in a real browser by config.test.ts.
import { html } from 'lit';
import {
  configure,
  define,
  findConfigArea,
  GlassConfig,
  GlassElement,
  getConfig,
  resetConfig,
  resolveSetting,
  type GlassSettingName,
} from '../../packages/core/src/index';

export class GlassConfigTestElement extends GlassElement {
  static tagName = 'glass-config-test-element';

  renders = 0;

  resolve(name: GlassSettingName) {
    return resolveSetting(this, name);
  }

  /** The `platform-*` and `control-size-*` custom states that are set. */
  metricStates(): string[] {
    return ['platform-ios', 'platform-macos', 'control-size-small', 'control-size-medium', 'control-size-large'].filter((name) =>
      this.hasCustomState(name),
    );
  }

  protected override render() {
    this.renders++;
    return html`<slot></slot>`;
  }
}

/** An element whose class has its own default glass level, as a popover has (`static defaultGlassLevel`, D: S09-h). */
export class GlassConfigThickElement extends GlassConfigTestElement {
  static override tagName = 'glass-config-thick-element';
  static defaultGlassLevel = 'thick';
}

/** The same with a value that is not a glass level: the global default applies. */
export class GlassConfigBadLevelElement extends GlassConfigTestElement {
  static override tagName = 'glass-config-bad-level-element';
  static defaultGlassLevel = 'wobbly';
}

/** A plain element with an open shadow root, to test lookups across shadow roots. */
export class GlassShadowHost extends HTMLElement {
  static tagName = 'glass-shadow-host';

  constructor() {
    super();
    this.attachShadow({ mode: 'open' }).innerHTML = '<glass-config-test-element id="inner"></glass-config-test-element><slot></slot>';
  }
}

const api = {
  findConfigArea,
  configure,
  getConfig,
  resetConfig,
  GlassConfig,
  GlassConfigTestElement,
  defineAll: () =>
    define(
      GlassConfig,
      GlassConfigTestElement,
      GlassConfigThickElement,
      GlassConfigBadLevelElement,
      GlassShadowHost as unknown as typeof GlassConfigTestElement,
    ),
};

declare global {
  interface Window {
    glassTest: typeof api;
  }
}

window.glassTest = api;
