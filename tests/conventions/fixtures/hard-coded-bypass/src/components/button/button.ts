import { css as style, html as markup, svg, unsafeCSS } from 'lit';
import * as lit from 'lit';
import { styleMap } from 'lit/directives/style-map.js';

const n = 3;
export const a = style`:host { padding: ${12}px; margin: ${n}rem; }`;
export const b = lit.css`:host { width: 50dvh; height: 10CQW; }`;
export const c = style`:host { color: #${n}; }`;
export const d = unsafeCSS('padding: 12px');
export const e = unsafeCSS(`margin: ${n}px; color: #fff`);
export const f = unsafeCSS('gap: ' + n + 'px');
export const g = markup`<svg><path fill="#fff" stroke-width="2px"></path></svg>`;
export const h = svg`<circle stroke="#abc" r="4px" />`;
export const i = styleMap({ width: 24, fontSize: '17px', color: '#fff', 'min-height': '2lh' });

export class GlassButton extends HTMLElement {
  static tagName = 'glass-button';
}

export const j = markup`<style>.x { margin: 4px; color: #fff; }</style>`;
const SHEET = 'padding: 8px';
export const k = unsafeCSS(SHEET);
export function apply(el: HTMLElement) {
  el.style.width = '12px';
  el.style.setProperty('--x', '3rem');
  el.style.cssText = 'gap: 5px';
}
