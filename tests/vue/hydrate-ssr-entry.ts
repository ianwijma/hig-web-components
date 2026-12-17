// Bundled for the server by ssr-hydrate.test.ts: the markup the Hydrate fixture renders on the server.
import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';
import Hydrate from './fixtures/Hydrate.vue';

export const html = (): Promise<string> => renderToString(createSSRApp(Hydrate));
