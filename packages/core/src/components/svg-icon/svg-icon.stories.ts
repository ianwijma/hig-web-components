import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html, svg, type TemplateResult } from 'lit';
import { GlassConfig } from '../config/config';
import { define } from '../../define';
import { tablerBell, tablerHome, tablerStar } from '../../icons/tabler.generated';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { defaultStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { TEXT_STYLES, type MetricPlatform } from '../../tokens/metrics';
import { GlassSvgIcon } from './svg-icon';

const meta: Meta = {
  title: 'Components/SVG icon (extra)',
  component: 'glass-svg-icon',
  tags: ['autodocs'],
};
export default meta;

type Story = StoryObj;

/** An app's icon as a string: a ring and a dot in the 24 x 24 box. It is cleaned before it is drawn. */
const RING_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>';

/** A second string source: a heart with a gradient and a local reference. */
const HEART_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity="0.5"/><stop offset="1" stop-color="currentColor"/></linearGradient></defs><path d="M12 20.5 4.2 12.7a4.6 4.6 0 0 1 6.5-6.5l1.3 1.3 1.3-1.3a4.6 4.6 0 0 1 6.5 6.5z" fill="url(#g)"/></svg>';

/**
 * Markup with a script, handlers, a link out of the page (its circle goes with it) and an image mask: the icon draws the
 * safe rest, a ring and a square in currentColor, and runs nothing.
 */
const UNSAFE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" onload="alert(1)"><script>alert(1)</script><a href="javascript:alert(1)"><circle cx="12" cy="12" r="5" fill="currentColor"/></a><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2" onclick="alert(1)"/><rect x="9" y="9" width="6" height="6" fill="currentColor" mask="image-set(&quot;http://evil.test/x.png&quot; 1x)"/></svg>';

/** The slotted fallback: a square, so it differs from the string icons. */
const SLOTTED_SQUARE =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="16" height="16" rx="3"></rect></svg>';

const stories: ComponentStories = {
  tag: 'glass-svg-icon',
  register: () => define(GlassConfig, GlassSvgIcon),
  args: { svg: RING_SVG, label: 'Ring' },
  content: SLOTTED_SQUARE,
  states: [
    { name: 'string source', attributes: {}, properties: { svg: HEART_SVG } },
    { name: 'slotted fallback', attributes: {}, properties: {} },
    { name: 'string wins over slot', attributes: {}, properties: { svg: RING_SVG } },
    { name: 'invalid string', attributes: {}, properties: { svg: '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0' } },
    { name: 'cleaned string', attributes: {}, properties: { svg: UNSAFE_SVG } },
    { name: 'labelled', attributes: { label: 'Ring' }, properties: { svg: RING_SVG } },
    { name: 'decorative', attributes: { label: '' }, properties: { svg: RING_SVG } },
    { name: 'flip-rtl', attributes: { 'flip-rtl': true }, properties: { svg: HEART_SVG } },
  ],
};

export const Default = defaultStory(stories);
export const States = statesStory(stories);

function sizeLine(style: string, scale: string): TemplateResult {
  return html`<glass-svg-icon .svg=${RING_SVG} text-style=${style} scale=${scale}></glass-svg-icon>
    <glass-tabler-icon .icon=${tablerHome} text-style=${style} scale=${scale}></glass-tabler-icon>`;
}

function sizesPanel(platform: MetricPlatform): TemplateResult {
  return html`<glass-config platform=${platform}>
    <div class="panel">
      <div class="name">${platform === 'ios' ? 'iOS' : 'macOS'}: every text style, medium scale, own icon then Tabler icon</div>
      ${TEXT_STYLES.map(
        (style) => html`<div class="line" style=${textStyle(style.name)}>
          <span class="name">${style.name}</span>${sizeLine(style.name, 'medium')}<span>Ring ${style.name}</span>
        </div>`,
      )}
      <div class="name">Three scales at body, own icon then Tabler icon</div>
      ${(['small', 'medium', 'large'] as const).map(
        (scale) => html`<div class="line" style=${textStyle('body')}>
          <span class="name">${scale}</span>${sizeLine('body', scale)}<span>Ring ${scale}</span>
        </div>`,
      )}
    </div>
  </glass-config>`;
}

/** The own icon next to the Tabler icon at every text style on iOS and macOS, and at the three scales. Both have the same box. */
export const Sizes: Story = {
  render: () => {
    define(GlassConfig, GlassTablerIcon, GlassSvgIcon);
    return html`${STYLES}
      <div style="display: flex; flex-wrap: wrap">${sizesPanel('ios')}${sizesPanel('macos')}</div>`;
  },
};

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
