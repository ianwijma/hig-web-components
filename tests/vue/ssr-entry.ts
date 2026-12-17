// Bundled for the server by ssr.test.ts. Importing the wrapper entry here is the thing under test.
import { createSSRApp, h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { GlassBackdrop, GlassButton, GlassScrollView, GlassSeparator, GlassSwitch, GlassTablerIcon } from '../../packages/vue/src/index';

export const render = (component: object, props: Record<string, unknown>, text?: string): Promise<string> =>
  renderToString(createSSRApp({ render: () => h(component as never, props, text ? () => text : undefined) }));

export { GlassBackdrop, GlassButton, GlassScrollView, GlassSeparator, GlassSwitch, GlassTablerIcon };
