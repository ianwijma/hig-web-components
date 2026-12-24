import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { define } from '../../define';
import { defaultStory, type ComponentStories } from '../../../../../stories/template';
import { PAGE, el, iconButton, registerToolbars } from '../../../../../stories/toolbar';
import { tablerPlus } from '../../icons/tabler.generated';
import { GlassConfig } from '../config/config';
import { GlassList } from '../list/list';
import { GlassListRow } from '../list-row/list-row';
import { GlassNavBar } from '../nav-bar/nav-bar';
import { GlassNavStack } from './nav-stack';

const meta: Meta = {
  title: 'Components/Navigation stack',
  id: 'components-nav-stack',
  component: 'glass-nav-stack',
  tags: ['autodocs', 'focusable'],
};
export default meta;

function register(): void {
  registerToolbars();
  define(GlassNavBar, GlassNavStack, GlassList, GlassListRow, GlassConfig);
}

/** The size of the demo stacks: a phone, cut short so that a story fits the window. */
const PHONE = 'inline-size: 375px; block-size: 300px;';

const stories: ComponentStories = {
  tag: 'glass-nav-stack',
  register,
  args: { style: PHONE, path: 'folders inbox' },
  content:
    '<section data-screen="folders" aria-label="Folders"><glass-nav-bar heading="Folders" large-title></glass-nav-bar></section><section data-screen="inbox" aria-label="Inbox"><glass-nav-bar heading="Inbox"></glass-nav-bar></section>',
  states: [],
};

/** Two screens; edit `path` in the controls, or press the back button. */
export const Default: StoryObj = { ...defaultStory(stories), tags: ['focusable'] };

/** The number of stacks made so far: the names of the screens must be unique on the page. */
let count = 0;

/** One screen: a bar and a list whose rows push the next screen. */
function screen(stack: HTMLElement, name: string, heading: string, rows: string[], next?: string): HTMLElement {
  const section = el('section', { 'data-screen': name, 'aria-label': `${heading} ${count}`, style: 'background: var(--glass-color-background-grouped, var(--glass-color-background));' });
  const bar = el('glass-nav-bar', { heading, 'large-title': name === 'folders' });
  if (name === 'folders') bar.append(iconButton('New folder', tablerPlus, {}, 'trailing'));
  const list = el('glass-list', { variant: 'plain', 'aria-label': `${heading} rows ${count}` });
  for (const row of rows) {
    const item = el('glass-list-row', next ? { accessory: 'disclosure' } : {}, row);
    if (next) item.addEventListener('click', () => void (stack as GlassNavStack).push(next));
    list.append(item);
  }
  section.append(bar, list);
  return section;
}

/** Folders, a folder and a message. */
function mail(attributes: Record<string, string | boolean> = {}): HTMLElement {
  register();
  count += 1;
  const stack = el('glass-nav-stack', { style: PHONE, ...attributes });
  stack.append(
    screen(stack, 'folders', 'Folders', ['Inbox', 'Drafts', 'Sent', 'Archive', 'Junk'], 'inbox'),
    screen(stack, 'inbox', 'Inbox', ['Lunch on Friday', 'Your order', 'Notes from the meeting'], 'message'),
    screen(stack, 'message', 'Message', ['See you at noon.']),
  );
  return stack;
}

function grid(cells: { name: string; element: HTMLElement }[]): HTMLElement {
  const root = el('div', { style: `${PAGE} grid-template-columns: repeat(auto-fit, 375px);` });
  for (const cell of cells) {
    const box = el('div');
    box.append(el('div', { style: 'margin-block-end: var(--glass-space-content);' }, cell.name), cell.element);
    root.append(box);
  }
  return root;
}

/** The first screen, a pushed one and right-to-left text. Press a row to push, the back button or drag from the leading edge to pop. */
export const States: StoryObj = {
  render: () =>
    grid([
      { name: 'first screen', element: mail() },
      { name: 'pushed', element: mail({ path: 'folders inbox' }) },
      { name: 'right-to-left', element: mail({ path: 'folders inbox', dir: 'rtl' }) },
    ]),
};

/** The stack has no sizes of its own; its bars and rows have those of the platform. */
export const Sizes: StoryObj = {
  render: () =>
    grid([
      { name: 'ios', element: area('ios', mail({ path: 'folders inbox' })) },
      { name: 'macos', element: area('macos', mail({ path: 'folders inbox' })) },
    ]),
};

/** An area with a platform: the screens follow it, which they would not do with an attribute on the stack. */
function area(platform: string, content: HTMLElement): HTMLElement {
  const element = el('glass-config', { platform });
  element.append(content);
  return element;
}

/** A back swipe held half way: the screen follows the finger, the one below comes along and gets lighter. */
export const BackSwipe: StoryObj = {
  render: () => {
    const swipe = (attributes: Record<string, string | boolean>): HTMLElement => {
      const stack = mail({ path: 'folders inbox', ...attributes }) as GlassNavStack;
      void hold(stack, attributes.dir === 'rtl');
      return stack;
    };
    return grid([
      { name: 'held half way', element: swipe({}) },
      { name: 'held half way, right-to-left', element: swipe({ dir: 'rtl' }) },
    ]);
  },
};

/** Presses at the leading edge of the stack, drags to the middle and keeps the finger there. */
async function hold(stack: GlassNavStack, rtl: boolean): Promise<void> {
  const pointerId = 100 + count;
  // The visual tests wait for this attribute to go.
  stack.setAttribute('data-holding', '');
  const frame = (): Promise<unknown> => new Promise((resolve) => requestAnimationFrame(resolve));
  while (!stack.isConnected || !stack.querySelector('[data-screen="inbox"][data-glass-screen-place]')) await frame();
  await frame();
  const box = stack.getBoundingClientRect();
  const at = (travel: number): PointerEventInit => ({
    bubbles: true,
    composed: true,
    cancelable: true,
    pointerId,
    pointerType: 'touch',
    isPrimary: true,
    button: 0,
    buttons: 1,
    clientX: rtl ? box.right - 5 - travel : box.left + 5 + travel,
    clientY: box.top + box.height - 40,
  });
  stack.dispatchEvent(new PointerEvent('pointerdown', at(0)));
  for (const travel of [40, 120, 188]) {
    await frame();
    stack.dispatchEvent(new PointerEvent('pointermove', at(travel)));
  }
  stack.removeAttribute('data-holding');
}
