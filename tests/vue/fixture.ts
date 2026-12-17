// Bundled and loaded in a real browser by the tests in tests/vue. The app registers the elements (`define`), the
// wrappers do not, so a test can mount before or after.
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
  define: () => define(GlassSwitch, GlassButton, GlassSurface, GlassSpinner, GlassTablerIcon),
};

declare global {
  interface Window {
    vueFixture: typeof api;
  }
}

window.vueFixture = api;
