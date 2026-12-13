// Bundled and loaded in a real browser by glass-element.test.ts.
import { html } from 'lit';
import { define, GlassElement } from '../../packages/core/src/index';

export class GlassTestElement extends GlassElement {
  static tagName = 'glass-test-element';

  static override properties = {
    ...GlassElement.properties,
    label: { reflect: true },
    active: { type: Boolean, reflect: true },
  };

  declare label: string;
  declare active: boolean;

  constructor() {
    super();
    this.label = '';
    this.active = false;
  }

  configSubscribed = 0;
  configUnsubscribed = 0;

  protected override subscribeConfig() {
    this.configSubscribed++;
    return () => {
      this.configUnsubscribed++;
    };
  }

  get exposedInternals() {
    return this.internals;
  }

  toggleState(name: string, on: boolean) {
    this.setCustomState(name, on);
  }

  protected override render() {
    return html`<button id="inner">${this.label}</button>`;
  }
}

declare global {
  interface Window {
    GlassTestElement: typeof GlassTestElement;
    defineTestElement: () => void;
  }
}

window.GlassTestElement = GlassTestElement;
window.defineTestElement = () => define(GlassTestElement);
