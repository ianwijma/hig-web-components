import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html, type TemplateResult } from 'lit';
import { GlassConfig } from '../config/config';
import { define } from '../../define';
import {
  tablerArrowLeft,
  tablerBell,
  tablerChevronRight,
  tablerHeart,
  tablerHeartFilled,
  tablerHome,
  tablerSettings,
  tablerStar,
  tablerStarFilled,
} from '../../icons/tabler.generated';
import { defaultStory, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { TEXT_STYLES, type MetricPlatform } from '../../tokens/metrics';
import { GlassTablerIcon } from './tabler-icon';

const meta: Meta = {
  title: 'Components/Tabler icon',
  component: 'glass-tabler-icon',
  tags: ['autodocs'],
};
export default meta;

type Story = StoryObj;

const stories: ComponentStories = {
  tag: 'glass-tabler-icon',
  register: () => define(GlassConfig, GlassTablerIcon),
  args: { icon: tablerHome, label: 'Home' },
  states: [
    { name: 'outline', attributes: {}, properties: { icon: tablerStar } },
    { name: 'filled', attributes: {}, properties: { icon: tablerStarFilled } },
    { name: 'labelled', attributes: { label: 'Favourite' }, properties: { icon: tablerStarFilled } },
    { name: 'flip-rtl', attributes: { 'flip-rtl': true }, properties: { icon: tablerHeart } },
    { name: 'headline', attributes: { 'text-style': 'headline' }, properties: { icon: tablerBell } },
    { name: 'caption-1', attributes: { 'text-style': 'caption-1' }, properties: { icon: tablerBell } },
  ],
  sizes: { attribute: 'scale', values: ['small', 'medium', 'large'] },
};

export const Default = defaultStory(stories);
export const States = statesStory(stories);
export const Sizes = sizesStory(stories);

const STYLES = html`<style>
  .panel {
    padding: var(--glass-space-content);
    background: var(--glass-color-background);
    color: var(--glass-color-label);
    font-family: var(--glass-font-sans);
  }
  .columns {
    display: flex;
    flex-wrap: wrap;
  }
  .columns > * {
    flex: 1 1 30em;
  }
  .line {
    display: flex;
    align-items: center;
    gap: 0.5em;
    margin-block: 0.15em;
  }
  .line .name {
    flex: none;
    inline-size: 8em;
    font: var(--glass-font-caption-1-weight) var(--glass-font-caption-1-size) / var(--glass-font-caption-1-line-height) var(--glass-font-sans);
  }
  h3 {
    margin-block: 0.5em 0.25em;
    font: var(--glass-font-caption-1-weight) var(--glass-font-caption-1-size) / var(--glass-font-caption-1-line-height) var(--glass-font-sans);
  }
</style>`;

function textStyle(name: string): string {
  return `font: var(--glass-font-${name}-weight) var(--glass-font-${name}-size) / var(--glass-font-${name}-line-height) var(--glass-font-sans); letter-spacing: var(--glass-font-${name}-tracking)`;
}

function platformPanel(platform: MetricPlatform): TemplateResult {
  return html`<glass-config platform=${platform}>
    <div class="panel">
      <h3>${platform === 'ios' ? 'iOS' : 'macOS'}: every text style, medium scale, icon then text</h3>
      ${TEXT_STYLES.map(
        (style) => html`<div class="line" style=${textStyle(style.name)}>
          <span class="name">${style.name}</span>
          <glass-tabler-icon .icon=${tablerHome} text-style=${style.name}></glass-tabler-icon>
          <glass-tabler-icon .icon=${tablerBell} text-style=${style.name}></glass-tabler-icon>
          <glass-tabler-icon .icon=${tablerStarFilled} text-style=${style.name}></glass-tabler-icon>
          <span>Home ${style.name}</span>
        </div>`,
      )}
      <h3>Three scales at body, icon then text</h3>
      ${(['small', 'medium', 'large'] as const).map(
        (scale) => html`<div class="line" style=${textStyle('body')}>
          <span class="name">${scale}</span>
          <glass-tabler-icon .icon=${tablerSettings} scale=${scale}></glass-tabler-icon>
          <glass-tabler-icon .icon=${tablerHeartFilled} scale=${scale}></glass-tabler-icon>
          <span>Settings ${scale}</span>
        </div>`,
      )}
    </div>
  </glass-config>`;
}

/** Every text style with text next to the icons (outline and filled), and the three scales. The stroke is 1.5 for regular weights and 2 for semibold and bold. */
export const TextStylesAndScales: Story = {
  name: 'Text styles and scales',
  render: () => {
    define(GlassConfig, GlassTablerIcon);
    return html`${STYLES}
      <div class="columns">${platformPanel('ios')}${platformPanel('macos')}</div>`;
  },
};

function rtlRow(direction: 'ltr' | 'rtl'): TemplateResult {
  return html`<div class="line" dir=${direction} style=${textStyle('body')}>
    <span class="name">${direction}</span>
    <glass-tabler-icon .icon=${tablerArrowLeft}></glass-tabler-icon>
    <glass-tabler-icon .icon=${tablerChevronRight}></glass-tabler-icon>
    <glass-tabler-icon .icon=${tablerHome}></glass-tabler-icon>
    <glass-tabler-icon .icon=${tablerStar}></glass-tabler-icon>
    <glass-tabler-icon .icon=${tablerArrowLeft} flip-rtl="false"></glass-tabler-icon>
    <glass-tabler-icon .icon=${tablerHeart} flip-rtl></glass-tabler-icon>
    <span>arrow-left, chevron-right, home, star, arrow-left flip-rtl="false", heart flip-rtl</span>
  </div>`;
}

/** Direction icons mirror in right-to-left text. Universal icons stay. `flip-rtl` overrides per icon. */
export const RightToLeft: Story = {
  name: 'Right to left',
  render: () => {
    define(GlassConfig, GlassTablerIcon);
    return html`${STYLES}
      <glass-config platform="ios">
        <div class="panel">${rtlRow('ltr')}${rtlRow('rtl')}</div>
      </glass-config>`;
  },
};
