// Bundled and loaded in a real browser by the tests in tests/vue. The wrappers register their own element on first
// use, so the fixture does not call `define()` for the wrapped elements (only `defineApp`, for the test that does).
import { type App, createApp, createSSRApp } from 'vue';
import { define, GlassButton, GlassSpinner, GlassSurface, GlassSwitch, GlassTablerIcon } from '../../packages/core/src/index';
import { tablerShoppingCart } from '../../packages/core/src/icons/tabler.generated';
import ButtonForms from './fixtures/ButtonForms.vue';
import Events from './fixtures/Events.vue';
import Hydrate from './fixtures/Hydrate.vue';
import Model from './fixtures/Model.vue';
import Props from './fixtures/Props.vue';
import Slots from './fixtures/Slots.vue';
import { type FixtureState, fresh, state } from './fixtures/state';

const components = { ButtonForms, Events, Model, Props, Slots };
let app: App | undefined;

const api = {
  state,
  icon: tablerShoppingCart,
  /** Mounts a fixture component with the given state. */
  mount(name: keyof typeof components, init: Partial<FixtureState> = {}) {
    Object.assign(state, fresh(), init);
    const host = document.createElement('div');
    host.id = 'app';
    document.body.append(host);
    app = createApp(components[name]);
    app.mount(host);
  },
  /** Hydrates server-rendered markup with the Hydrate fixture. */
  hydrate(html: string) {
    document.body.innerHTML = `<div id="app">${html}</div>`;
    app = createSSRApp(Hydrate);
    app.mount('#app');
  },
  unmount() {
    app?.unmount();
    app = undefined;
  },
  /** The elements the wrapped ones draw with. Core has no way yet to register an element's dependencies, and the
   *  wrappers register only their own element, so a page that wants the full looks registers these itself. */
  defineNested: () => define(GlassSurface, GlassSpinner),
  /** An app that registers the wrapped elements itself, as it did before the wrappers did it. */
  defineApp: () => define(GlassSwitch, GlassButton, GlassTablerIcon),
  /** For the registration tests. */
  GlassSwitch,
  registered: (tag: string) => customElements.get(tag) !== undefined,
};

declare global {
  interface Window {
    vueFixture: typeof api;
  }
}

window.vueFixture = api;
