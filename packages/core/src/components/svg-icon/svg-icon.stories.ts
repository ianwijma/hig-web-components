import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html, svg, type TemplateResult } from 'lit';
import { GlassConfig } from '../config/config';
import { define } from '../../define';
import { tablerBell, tablerHome, tablerStar } from '../../icons/tabler.generated';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { GlassSvgIcon } from './svg-icon';

const meta: Meta = { title: 'Components/SVG icon (extra)' };
export default meta;

type Story = StoryObj;

const STYLES = html`<style>
  .panel {
    padding: 12px;
    background: var(--glass-color-background);
    color: var(--glass-color-label);
    font-family: var(--glass-font-sans);
  }
  .line {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 4px 0;
  }
  .name {
    flex: none;
    width: 110px;
    font: 12px/1.4 var(--glass-font-sans);
  }
</style>`;

/** An app's own icon: a filled ring and a dot, in the 24 x 24 box. */
const OWN_ICON: TemplateResult = html`${svg`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"></circle><circle cx="12" cy="12" r="3" fill="currentColor"></circle></svg>`}`;

function textStyle(name: string): string {
  return `font: var(--glass-font-${name}-weight) var(--glass-font-${name}-size) / var(--glass-font-${name}-line-height) var(--glass-font-sans)`;
}

function mixedLine(name: string): TemplateResult {
  return html`<div class="line" style=${textStyle(name)}>
    <span class="name">${name}</span>
    <glass-tabler-icon .icon=${tablerHome} text-style=${name}></glass-tabler-icon>
    <glass-svg-icon text-style=${name}>${OWN_ICON}</glass-svg-icon>
    <glass-tabler-icon .icon=${tablerStar} text-style=${name}></glass-tabler-icon>
    <glass-svg-icon text-style=${name} scale="large">${OWN_ICON}</glass-svg-icon>
    <glass-tabler-icon .icon=${tablerBell} text-style=${name} scale="small"></glass-tabler-icon>
    <span>Tabler and own icons at ${name}</span>
  </div>`;
}

/** One page with two icon sets: Tabler (`glass-tabler-icon`) and the app's own SVG (`glass-svg-icon`) share one box size at each text style. */
export const MixedSets: Story = {
  name: 'Mixed sets',
  render: () => {
    define(GlassConfig, GlassTablerIcon, GlassSvgIcon);
    return html`${STYLES}
      <glass-config platform="ios">
        <div class="panel">${['large-title', 'title-2', 'headline', 'body', 'footnote'].map(mixedLine)}</div>
      </glass-config>`;
  },
};

/** The own SVG icon does not mirror by default. `flip-rtl` mirrors it in right-to-left text. */
export const RightToLeft: Story = {
  name: 'Right to left',
  render: () => {
    define(GlassConfig, GlassSvgIcon);
    const arrow = html`${svg`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h14"></path><path d="M13 6l6 6-6 6"></path></svg>`}`;
    return html`${STYLES}
      <glass-config platform="ios">
        <div class="panel">
          ${(['ltr', 'rtl'] as const).map(
            (dir) => html`<div class="line" dir=${dir} style=${textStyle('body')}>
              <span class="name">${dir}</span>
              <glass-svg-icon>${arrow}</glass-svg-icon>
              <glass-svg-icon flip-rtl>${arrow}</glass-svg-icon>
              <span>default, flip-rtl</span>
            </div>`,
          )}
        </div>
      </glass-config>`;
  },
};
