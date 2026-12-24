import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import type { GlassLevel } from '../../config/settings';
import { define } from '../../define';
import { BAND_BACKGROUND, glassPage } from '../../../../../stories/glass-page';
import { holdFocus } from '../../../../../stories/press';
import { defaultStory, renderComponent, sizesStory, statesStory, wrapper, type ComponentStories } from '../../../../../stories/template';
import { GlassColorWell } from './color-well';

const meta: Meta = {
  title: 'Components/Color well',
  component: 'glass-color-well',
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** The well has no label of its own: an app names it with `<label>`, `aria-labelledby` or `aria-label`, as every story here does. */
const LABEL = 'Tint';

const stories: ComponentStories = {
  tag: 'glass-color-well',
  register: () => define(GlassColorWell),
  args: { value: '#ff9500', alpha: false, disabled: false, 'aria-label': LABEL },
  states: [
    { name: 'colour', attributes: { 'aria-label': LABEL, value: '#34c759' } },
    { name: 'no value (black)', attributes: { 'aria-label': LABEL } },
    { name: 'white', attributes: { 'aria-label': LABEL, value: '#ffffff' } },
    { name: 'opacity', attributes: { 'aria-label': LABEL, alpha: true, value: '#af52de66' } },
    { name: 'disabled', attributes: { 'aria-label': LABEL, value: '#ff3b30', disabled: true } },
  ],
  page: true,
};

type Well = HTMLElement & { updateComplete: Promise<unknown> };

function statesWithFocus(): StoryObj {
  const plain = statesStory(stories);
  return {
    render: (args, context) => {
      const root = (plain.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
      const row = document.createElement('div');
      row.className = 'glass-story-row';
      const label = document.createElement('span');
      label.className = 'glass-story-label';
      label.textContent = 'focus-visible';
      const well = renderComponent('glass-color-well', { 'aria-label': LABEL, value: '#007aff' }) as Well;
      void well.updateComplete.then(() => holdFocus(well.shadowRoot!.querySelector<HTMLElement>('.control')!));
      row.append(label, well);
      root.append(row);
      return root;
    },
  };
}

export const Default = defaultStory(stories);
export const States = statesWithFocus();
export const Sizes = sizesStory(stories);
/** The well with its picker open. The focus moves into the picker on load, so the keyboard run of the visual tests skips it; `color-well.test.ts` covers the keys. */
export const Open: StoryObj = {
  tags: ['keyboard-exempt'],
  render: () => {
    stories.register?.();
    const root = wrapper();
    root.setAttribute('style', 'min-block-size: 560px; text-align: center;');
    const well = renderComponent('glass-color-well', { 'aria-label': LABEL, value: '#0f74cf', motion: 'none' }) as Well;
    root.append(well);
    void well.updateComplete.then(() => requestAnimationFrame(() => well.shadowRoot!.querySelector<HTMLElement>('.control')!.click()));
    return root;
  },
};
/** The open picker over a `glass-backdrop`, so the WebGL renderer draws the glass of the popover. */
export const Webgl: StoryObj = {
  tags: ['keyboard-exempt'],
  render: () => {
    stories.register?.();
    const page = glassPage();
    page.setAttribute('style', 'position: relative; min-block-size: 560px; text-align: center;');
    const well = renderComponent('glass-color-well', { 'aria-label': LABEL, value: '#0f74cf', motion: 'none' }) as Well;
    page.append(well);
    void well.updateComplete.then(() => requestAnimationFrame(() => well.click()));
    return page;
  },
};
/** The open picker on the most frosted, the middle and the clear glass, over flat bands. The `Open` story has the default, `thick`. */
export const GlassLevels: StoryObj = {
  tags: ['keyboard-exempt'],
  render: () => {
    stories.register?.();
    const root = document.createElement('div');
    root.setAttribute('style', `display: grid; grid-template-columns: repeat(3, 400px); ${BAND_BACKGROUND}`);
    for (const level of ['frosted', 'regular', 'clear'] satisfies GlassLevel[]) {
      const cell = document.createElement('div');
      cell.setAttribute('style', 'min-block-size: 480px; text-align: center;');
      const well = renderComponent('glass-color-well', { 'aria-label': `${LABEL} ${level}`, value: '#0f74cf', 'glass-level': level, motion: 'none' }) as Well;
      cell.append(well);
      root.append(cell);
      void well.updateComplete.then(() =>
        requestAnimationFrame(() => {
          // `manual`: an `auto` popover would close the others.
          const popover = well.shadowRoot!.querySelector<HTMLElement>('.popover')!;
          popover.setAttribute('popover', 'manual');
          (popover as unknown as { showPopover(options: object): void }).showPopover({ source: well.shadowRoot!.querySelector('.control') });
        }),
      );
    }
    return root;
  },
};
export const AccessibilityIncreaseContrast: StoryObj = {
  render: () => {
    stories.register?.();
    configure({ contrast: 'more' });
    const root = wrapper();
    for (const platform of ['ios', 'macos']) root.append(renderComponent('glass-color-well', { 'aria-label': `${LABEL} ${platform}`, platform, value: '#ffcc00' }), ' ');
    return root;
  },
};
