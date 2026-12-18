import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { renderComponent, sizesStory, statesStory, wrapper, type ComponentStories } from '../../../../../stories/template';
import { GlassScrollView } from '../scroll-view/scroll-view';
import { GlassRefreshControl, type GlassRefreshEvent } from './refresh-control';

const meta: Meta = {
  title: 'Components/Refresh control',
  component: 'glass-refresh-control',
  tags: ['autodocs'],
};
export default meta;

function register(): void {
  define(GlassRefreshControl, GlassScrollView);
}

/** Rows to scroll: a scroll view of a fixed height, so the control has something to wrap. */
const ROWS = Array.from({ length: 12 }, (_, index) => `<div style="padding: 12px 16px; border-block-end: 1px solid var(--glass-color-separator)">Message ${index + 1}</div>`).join('');
const VIEW = `<glass-scroll-view aria-label="Messages" tabindex="0" style="block-size: 240px; background: var(--glass-color-background); color: var(--glass-color-label)">${ROWS}</glass-scroll-view>`;

/** The work the app does to load the data. */
const load = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 1500));

/**
 * Pull the list down at its top (touch, pen or mouse) and let go past the threshold: the spinner spins, `glass-refresh`
 * fires, and `event.waitUntil(load())` ends the refresh when the promise settles. Below the threshold the list springs back.
 */
export const Default: StoryObj = {
  render: () => {
    register();
    const root = wrapper();
    const control = renderComponent('glass-refresh-control', {}, VIEW);
    control.addEventListener('glass-refresh', (event) => (event as GlassRefreshEvent).waitUntil(load()));
    root.append(control);
    return root;
  },
};

/**
 * The keyboard alternative (S41-g): the library ships none, so the app offers its own. Here a toolbar button sets
 * `refreshing` and loads; the pull and the button do the same work.
 */
export const KeyboardAlternative: StoryObj = {
  tags: ['focusable'],
  render: () => {
    register();
    const root = wrapper();
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Refresh';
    button.setAttribute('style', 'margin-block-end: 8px; background: var(--glass-color-fill); color: var(--glass-color-label); border: 1px solid var(--glass-color-label); padding: 8px 16px; font: inherit;');
    const control = renderComponent('glass-refresh-control', {}, VIEW) as GlassRefreshControl;
    const run = async (): Promise<void> => {
      control.refreshing = true;
      await load();
      control.refreshing = false;
    };
    button.addEventListener('click', () => void run());
    control.addEventListener('glass-refresh', () => void (async () => {
      await load();
      control.refreshing = false;
    })());
    root.append(button, control);
    return root;
  },
};

const stories: ComponentStories = {
  tag: 'glass-refresh-control',
  register,
  content: VIEW,
  states: [
    { name: 'default', attributes: {} },
    { name: 'refreshing', attributes: { refreshing: true } },
    { name: 'disabled', attributes: { disabled: true } },
    { name: 'gestures off', attributes: { gestures: 'off' } },
    { name: 'RTL', attributes: { dir: 'rtl' } },
    { name: 'motion none', attributes: { motion: 'none' } },
    { name: 'iOS', attributes: { platform: 'ios', refreshing: true } },
    { name: 'macOS', attributes: { platform: 'macos', refreshing: true } },
  ],
};

/** Every state in a column. Pull a list to try it. */
export const States = statesStory(stories);

/** Every platform and control size, refreshing so the indicator shows. */
export const Sizes: StoryObj = sizesStory({ ...stories, args: { refreshing: true } });

/** Reduce Motion: the release jumps (no animation), the drag still follows the pointer. */
export const AccessibilityReduceMotion: StoryObj = {
  render: (args, context) => {
    register();
    const rows: ComponentStories = {
      ...stories,
      states: [
        { name: 'reduced', attributes: { motion: 'reduced' } },
        { name: 'reduced, refreshing', attributes: { motion: 'reduced', refreshing: true } },
      ],
    };
    return (statesStory(rows).render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
  },
};

/** Increase Contrast: the spinner uses the primary label colour. */
export const AccessibilityIncreaseContrast: StoryObj = {
  render: (args, context) => {
    register();
    configure({ contrast: 'more' });
    return (States.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
  },
};
