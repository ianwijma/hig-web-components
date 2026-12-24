// Bundled and loaded in a real browser by the tests in tests/vue. The wrappers register their own element on first
// use, so the fixture does not call `define()` for the wrapped elements (only `defineApp`, for the test that does).
import { type App, createApp, createSSRApp } from 'vue';
import { define, GlassButton, GlassSwitch, GlassTablerIcon } from '../../packages/core/src/index';
import { tablerShoppingCart } from '../../packages/core/src/icons/tabler.generated';
import AlertValue from './fixtures/AlertValue.vue';
import ButtonForms from './fixtures/ButtonForms.vue';
import Code from './fixtures/Code.vue';
import Dialogs from './fixtures/Dialogs.vue';
import Events from './fixtures/Events.vue';
import Fake from './fixtures/Fake.vue';
import ColorImage from './fixtures/ColorImage.vue';
import Hierarchy from './fixtures/Hierarchy.vue';
import Hydrate from './fixtures/Hydrate.vue';
import Model from './fixtures/Model.vue';
import Navigation from './fixtures/Navigation.vue';
import HydrateScroll from './fixtures/HydrateScroll.vue';
import Palette from './fixtures/Palette.vue';
import PopUpButtonValue from './fixtures/PopUpButtonValue.vue';
import Props from './fixtures/Props.vue';
import Scroll from './fixtures/Scroll.vue';
import Slots from './fixtures/Slots.vue';
import Unmount from './fixtures/Unmount.vue';
import Wheels from './fixtures/Wheels.vue';
import { type FixtureState, fresh, state } from './fixtures/state';

const components = { AlertValue, ButtonForms, Code, ColorImage, Dialogs, Events, Fake, Hierarchy, Model, Navigation, Palette, PopUpButtonValue, Props, Scroll, Slots, Unmount, Wheels };
let app: App | undefined;
let held: (() => void) | undefined;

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
  /** Hydrates server-rendered markup with the HydrateScroll fixture (S04). */
  hydrateScroll(html: string) {
    document.body.innerHTML = `<div id="app">${html}</div>`;
    app = createSSRApp(HydrateScroll);
    app.mount('#app');
  },
  unmount() {
    app?.unmount();
    app = undefined;
  },
  /** Keeps every `customElements.define` call waiting, so what is mounted next is created before its element is
   *  defined (the wrappers register first, so a test cannot get this any other way). `release` defines them. */
  hold() {
    const queue: Array<[string, CustomElementConstructor, ElementDefinitionOptions | undefined]> = [];
    customElements.define = (tag, ctor, options) => void queue.push([tag, ctor, options]);
    held = () => {
      delete (customElements as { define?: unknown }).define;
      for (const [tag, ctor, options] of queue) if (!customElements.get(tag)) customElements.define(tag, ctor, options);
      held = undefined;
    };
  },
  release() {
    held?.();
  },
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
