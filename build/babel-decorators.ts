// Converts standard decorators (`@property() accessor x`) in component source (D: G2-a).
// Vite 8 (Oxc) does not lower them, so browsers would get invalid code.
// One plugin, used by the package build (packages/core/vite.config.ts), the browser
// tests (tests/base-element) and Storybook (.storybook/main.ts).
//
// Babel only lowers the decorators and keeps the TypeScript syntax; Oxc removes the types after.
import { transformAsync } from '@babel/core';
import type { Plugin } from 'vite';

export function babelDecorators(): Plugin {
  return {
    name: 'glass-babel-decorators',
    enforce: 'pre',
    async transform(code, id) {
      const file = id.split('?')[0]!;
      if (!/\.ts$/.test(file) || file.includes('/node_modules/') || !code.includes('@')) return null;
      const result = await transformAsync(code, {
        filename: file,
        babelrc: false,
        configFile: false,
        sourceMaps: true,
        plugins: [
          '@babel/plugin-syntax-typescript',
          ['@babel/plugin-proposal-decorators', { version: '2023-11' }],
        ],
      });
      return result?.code ? { code: result.code, map: result.map as never } : null;
    },
  };
}
