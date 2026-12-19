import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { defaultStory, renderComponent, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassTabView } from './tab-view';

const meta: Meta = {
  title: 'Components/Tab view',
  component: 'glass-tab-view',
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** The view has no label of its own: an app names it with `aria-label` or `aria-labelledby`, as every story here does. */
const LABEL = 'Settings';
const WIDTH = 'inline-size: 360px;';

const tab = (value: string, text: string, extra = ''): string => `<glass-segment value="${value}" ${extra}>${text}</glass-segment>`;
const pane = (text: string): string => `<div slot="panel" style="min-block-size: 64px;">${text}</div>`;

const SEGMENTS = tab('general', 'General') + tab('advanced', 'Advanced') + tab('about', 'About');
const PANES = pane('General settings') + pane('Advanced settings') + pane('About this app');
const CONTENT = SEGMENTS + PANES;
const WITH_DISABLED = tab('general', 'General') + tab('advanced', 'Advanced', 'disabled') + tab('about', 'About') + PANES;

const stories: ComponentStories = {
  tag: 'glass-tab-view',
  register: () => define(GlassTabView),
  args: { value: 'general', activation: 'automatic', 'aria-label': LABEL, style: WIDTH },
  content: CONTENT,
  // The row is translucent (the segmented track) and the macOS box too: the Default story is drawn on the page background, as an app does.
  page: true,
  states: [
    { name: 'first selected', attributes: { 'aria-label': LABEL, style: WIDTH, value: 'general' } },
    { name: 'last selected', attributes: { 'aria-label': LABEL, style: WIDTH, value: 'about' } },
    { name: 'manual activation', attributes: { 'aria-label': LABEL, style: WIDTH, value: 'advanced', activation: 'manual' } },
    { name: 'RTL', attributes: { 'aria-label': LABEL, style: WIDTH, value: 'general', dir: 'rtl' } },
  ],
};

const PAGE =
  'display: grid; grid-template-columns: repeat(2, max-content); gap: calc(var(--glass-space-content) * 2); padding: var(--glass-space-content); background: var(--glass-color-background); color: var(--glass-color-label); font: var(--glass-font-body-weight) var(--glass-font-footnote-size) / var(--glass-font-footnote-line-height) var(--glass-font-sans);';

/** A labelled grid of cells. Every view on the page has its own name. */
function grid(cells: { name: string; attributes: Record<string, string | boolean>; content?: string; dir?: string }[]): HTMLElement {
  stories.register?.();
  const root = document.createElement('div');
  root.setAttribute('style', PAGE);
  if (cells.some((cell) => cell.dir)) root.setAttribute('dir', cells.find((cell) => cell.dir)!.dir!);
  for (const cell of cells) {
    const wrapper = document.createElement('div');
    const title = document.createElement('div');
    title.setAttribute('style', 'margin-block-end: var(--glass-space-content);');
    title.textContent = cell.name;
    wrapper.append(title, renderComponent('glass-tab-view', { 'aria-label': `${LABEL}, ${cell.name}`, style: WIDTH, ...cell.attributes }, cell.content ?? CONTENT));
    root.append(wrapper);
  }
  return root;
}

/** The cells of the contrast and transparency stories: both platforms, with a disabled tab and the second tab selected. */
function contrastCells(): { name: string; attributes: Record<string, string | boolean>; content?: string }[] {
  return ['macos', 'ios'].flatMap((platform) => [
    { name: `${platform} selected`, attributes: { platform, value: 'general' } },
    { name: `${platform} disabled tab`, attributes: { platform, value: 'about' }, content: WITH_DISABLED },
  ]);
}

export const Default = defaultStory(stories);
export const States = statesStory(stories);
export const Sizes = sizesStory(stories);

/** macOS (NSTabView): the row is centred and straddles the top edge of the content box. */
export const MacOS: StoryObj = {
  render: () => grid([{ name: 'macOS', attributes: { platform: 'macos', value: 'advanced' } }]),
};

/** iPadOS and iOS: the segmented row is centred above the content box. */
export const IPad: StoryObj = {
  render: () => grid([{ name: 'iPad', attributes: { platform: 'ios', value: 'advanced' } }]),
};

/** Manual activation: the arrow keys move focus only, Space or Enter select. */
export const ManualActivation: StoryObj = {
  render: () => grid(['macos', 'ios'].map((platform) => ({ name: `${platform} manual`, attributes: { platform, activation: 'manual', value: 'general' } }))),
};

/** A disabled tab is dimmed, skipped by the keys and never selected. */
export const DisabledTab: StoryObj = {
  render: () => grid(['macos', 'ios'].map((platform) => ({ name: `${platform} disabled tab`, attributes: { platform, value: 'general' }, content: WITH_DISABLED }))),
};

/** Right-to-left text: the tabs run from the right and Left and Right swap. */
export const RTL: StoryObj = {
  render: () => grid(['macos', 'ios'].map((platform) => ({ name: `${platform} RTL`, attributes: { platform, value: 'general' }, dir: 'rtl' }))),
};

/** Reduce Motion: the thumb jumps to the selected tab. */
export const ReduceMotion: StoryObj = {
  render: () => {
    stories.register?.();
    configure({ motion: 'reduced' });
    return grid(['macos', 'ios'].map((platform) => ({ name: `${platform} reduced motion`, attributes: { platform, value: 'advanced' } })));
  },
};

/** Increase Contrast: a line around the content box and a border on the row. */
export const AccessibilityIncreaseContrast: StoryObj = {
  render: () => {
    stories.register?.();
    configure({ contrast: 'more' });
    return grid(contrastCells());
  },
};

/** Reduce Transparency: the macOS fill is opaque. */
export const AccessibilityReducedTransparency: StoryObj = {
  render: () => {
    stories.register?.();
    configure({ transparency: 'reduced' });
    return grid(contrastCells());
  },
};
