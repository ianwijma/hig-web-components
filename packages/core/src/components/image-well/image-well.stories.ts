import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { holdFocus } from '../../../../../stories/press';
import { defaultStory, renderComponent, sizesStory, statesStory, wrapper, type ComponentStories } from '../../../../../stories/template';
import { GlassImageWell } from './image-well';

const meta: Meta = {
  title: 'Components/Image well',
  component: 'glass-image-well',
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** The well has no label of its own: an app names it with `<label>`, `aria-labelledby` or `aria-label`, as every story here does. */
const LABEL = 'Photo';

/** A small picture in flat colours: a sun over two hills. */
const PICTURE =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90" width="120" height="90"><path fill="#8fd3ff" d="M0 0h120v90H0z"/><circle cx="88" cy="26" r="12" fill="#ffd60a"/><path fill="#34a853" d="M0 90V60l35-22 45 52z"/><path fill="#1e7d3c" d="M45 90l40-38 35 26v12z"/></svg>';
const SRC = `data:image/svg+xml,${encodeURIComponent(PICTURE)}`;

/** A picture the user chose, as a file. */
const chosen = (): File => new File([PICTURE], 'hills.svg', { type: 'image/svg+xml' });

const stories: ComponentStories = {
  tag: 'glass-image-well',
  register: () => define(GlassImageWell),
  args: { src: '', accept: 'image/*', fit: 'contain', required: false, disabled: false, 'aria-label': LABEL },
  states: [
    { name: 'empty', attributes: { 'aria-label': LABEL } },
    { name: 'image from src', attributes: { 'aria-label': LABEL, src: SRC, alt: 'Hills' } },
    { name: 'cover', attributes: { 'aria-label': LABEL, src: SRC, alt: 'Hills', fit: 'cover' } },
    { name: 'disabled', attributes: { 'aria-label': LABEL, src: SRC, alt: 'Hills', disabled: true } },
  ],
  page: true,
};

type Well = HTMLElement & { file: File | null; updateComplete: Promise<unknown> };

function row(name: string, well: HTMLElement): HTMLElement {
  const element = document.createElement('div');
  element.className = 'glass-story-row';
  const label = document.createElement('span');
  label.className = 'glass-story-label';
  label.textContent = name;
  element.append(label, well);
  return element;
}

/** Drags a file over the well and never drops it. */
function holdFile(well: Well): void {
  void well.updateComplete.then(() => {
    const transfer = new DataTransfer();
    transfer.items.add(chosen());
    well.shadowRoot!.querySelector('.control')!.dispatchEvent(new DragEvent('dragenter', { bubbles: true, composed: true, cancelable: true, dataTransfer: transfer }));
  });
}

function statesWithFile(): StoryObj {
  const plain = statesStory(stories);
  return {
    render: (args, context) => {
      const root = (plain.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
      root.append(row('chosen file', renderComponent('glass-image-well', { 'aria-label': LABEL }, undefined, { file: chosen() })));
      const target = renderComponent('glass-image-well', { 'aria-label': LABEL, motion: 'none' }) as Well;
      holdFile(target);
      root.append(row('drop target', target));
      const focused = renderComponent('glass-image-well', { 'aria-label': LABEL }) as Well;
      void focused.updateComplete.then(() => holdFocus(focused.shadowRoot!.querySelector<HTMLElement>('.control')!));
      root.append(row('focus-visible', focused));
      return root;
    },
  };
}

function both(attributes: Record<string, string>): HTMLElement {
  stories.register?.();
  const root = wrapper();
  for (const [name, value] of Object.entries(attributes)) root.setAttribute(name, value);
  for (const platform of ['ios', 'macos']) {
    root.append(row(platform, renderComponent('glass-image-well', { 'aria-label': `${LABEL} ${platform}`, platform }, undefined, { file: chosen() })));
    root.append(row(`${platform}, empty`, renderComponent('glass-image-well', { 'aria-label': `${LABEL} ${platform} empty`, platform })));
  }
  return root;
}

export const Default = defaultStory(stories);
export const States = statesWithFile();
export const Sizes = sizesStory(stories);
export const RTL: StoryObj = { render: () => both({ dir: 'rtl' }) };
export const AccessibilityIncreaseContrast: StoryObj = {
  render: () => {
    configure({ contrast: 'more' });
    return both({});
  },
};
