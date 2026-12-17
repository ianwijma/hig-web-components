// Bundled for the server by ssr-hydrate.test.ts: the markup the HydrateScroll fixture renders on the server (S04).
import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';
import HydrateScroll from './fixtures/HydrateScroll.vue';

export const html = (): Promise<string> => renderToString(createSSRApp(HydrateScroll));
