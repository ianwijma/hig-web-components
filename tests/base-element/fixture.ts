// Bundled and loaded in a real browser by glass-element.test.ts.
import { html } from 'lit';
import { property } from 'lit/decorators.js';
import { define, GlassElement } from '../../packages/core/src/index';

export class GlassTestElement extends GlassElement {
  static tagName = 'glass-test-element';

  @property({ reflect: true })
  accessor label = '';

  @property({ type: Boolean, reflect: true })
  accessor active = false;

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

/** Compile-time check: `internals` must stay protected. `typecheck` fails if it becomes public. */
export function readInternalsFromOutside(el: GlassTestElement) {
  // @ts-expect-error `internals` is protected
  return el.internals;
}

declare global {
  interface Window {
    GlassTestElement: typeof GlassTestElement;
    defineTestElement: () => void;
  }
}

window.GlassTestElement = GlassTestElement;
window.defineTestElement = () => define(GlassTestElement);
