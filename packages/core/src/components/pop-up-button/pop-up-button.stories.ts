import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { GLASS_LEVELS } from '../../config/settings';
import { configure } from '../../config/store';
import { define } from '../../define';
import { tablerApple, tablerCherry } from '../../icons/tabler.generated';
import { BAND_BACKGROUND, glassPage } from '../../../../../stories/glass-page';
import { buildMenu, type Entry } from '../../../../../stories/menu-cell';
import { defaultStory, renderComponent, sizesStory, statesStory, wrapper, type ComponentStories } from '../../../../../stories/template';
import { GlassPopUpButton } from './pop-up-button';

const meta: Meta = {
  title: 'Components/Pop-up button',
  component: 'glass-pop-up-button',
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** The choices of the stories: radio items (the first is selected), one with an icon. */
const ENTRIES: Entry[] = [
  { label: 'Apple', type: 'radio', checked: true, icon: tablerApple },
  { label: 'Cherry', type: 'radio', icon: tablerCherry },
  { label: 'Pear', type: 'radio' },
  { label: 'Plum', type: 'radio', disabled: true },
];

const BACKDROP = `padding: var(--glass-space-content); ${BAND_BACKGROUND} color: var(--glass-color-label);`;

/** The button content: a placeholder label and a marker for its menu. */
function content(label = 'Fruit'): string {
  return `${label}<template data-menu="${label}"></template>`;
}

/** Puts a built `glass-menu` of radio items in every button that has the placeholder. */
function withMenu(root: HTMLElement): HTMLElement {
  for (const holder of root.querySelectorAll<HTMLTemplateElement>('template[data-menu]')) {
    const menu = buildMenu(ENTRIES, { label: holder.dataset.menu ?? '' });
    menu.slot = 'menu';
    holder.replaceWith(menu);
  }
  return root;
}

const stories: ComponentStories = {
  tag: 'glass-pop-up-button',
  register: () => define(GlassPopUpButton),
  args: { variant: 'bordered', 'button-role': 'normal', 'control-size': 'medium', disabled: false, loading: false, required: false },
  content: content(),
  states: [
    { name: 'default', attributes: {} },
    { name: 'bordered', attributes: { variant: 'bordered' } },
    { name: 'borderless', attributes: { variant: 'borderless' } },
    { name: 'bordered-tinted', attributes: { variant: 'bordered-tinted' } },
    { name: 'bordered-prominent', attributes: { variant: 'bordered-prominent' } },
    { name: 'glass', attributes: { variant: 'glass', 'data-backdrop': '' } },
    { name: 'glass-prominent', attributes: { variant: 'glass-prominent', 'data-backdrop': '' } },
    { name: 'default value (value="Pear")', attributes: { value: 'Pear' } },
    { name: 'disabled', attributes: { disabled: true } },
    { name: 'loading', attributes: { loading: true } },
    { name: 'RTL', attributes: { dir: 'rtl' } },
  ],
};

/** Puts the glass rows on a backdrop, and a built menu in every button. */
function decorate(root: HTMLElement): HTMLElement {
  withMenu(root);
  for (const button of root.querySelectorAll<HTMLElement>('glass-pop-up-button[data-backdrop]')) {
    const holder = document.createElement('div');
    holder.setAttribute('style', `${BACKDROP} display: inline-block;`);
    button.replaceWith(holder);
    holder.append(button);
  }
  return root;
}

const states = statesStory(stories);

/** Every look, a default `value`, disabled, loading and right-to-left. The label is the selected item. */
export const States: StoryObj = {
  ...states,
  render: (args, context) => decorate((states.render as (a: unknown, c: unknown) => HTMLElement)(args, context)),
};

const defaultButton = defaultStory(stories);

/** One pop-up button on the page background. Click it, or press Enter, Space or the arrow keys: the menu opens on the selected item. */
export const Default: StoryObj = {
  ...defaultButton,
  render: (args, context) => {
    const root = wrapper();
    root.append((defaultButton.render as (a: unknown, c: unknown) => HTMLElement)(args, context));
    return withMenu(root);
  },
};

const sizes = sizesStory(stories);

/** iOS and macOS by small, medium and large. The macOS medium button is 100 by 24, the iOS one 65 by 44 (PROVISIONAL, S19). */
export const Sizes: StoryObj = {
  ...sizes,
  render: (args, context) => withMenu((sizes.render as (a: unknown, c: unknown) => HTMLElement)(args, context)),
};

/** Buttons on the backdrop under one global mode or in every glass level. */
function looks(cells: Record<string, string | boolean>[]): HTMLElement {
  define(GlassPopUpButton);
  const root = document.createElement('div');
  root.setAttribute('style', `${BACKDROP} display: grid; grid-template-columns: repeat(3, max-content); gap: var(--glass-space-content);`);
  for (const attributes of cells) root.append(renderComponent('glass-pop-up-button', attributes, content()));
  return withMenu(root);
}

const MODE_CELLS = (['bordered', 'borderless', 'bordered-tinted', 'bordered-prominent', 'glass', 'glass-prominent'] as const).map((variant) => ({ variant }));

/** Increase Contrast: a strong border and a bold label. The setting is global, so the mode is its own story. */
export const AccessibilityIncreaseContrast: StoryObj = {
  render: () => {
    configure({ contrast: 'more' });
    return looks(MODE_CELLS);
  },
};

/** Reduce Transparency: the glass looks become near-solid. */
export const AccessibilityReduceTransparency: StoryObj = {
  render: () => {
    configure({ transparency: 'reduced' });
    return looks(MODE_CELLS);
  },
};

/** The glass button at every glass level. */
export const GlassLevels: StoryObj = {
  render: () => looks(GLASS_LEVELS.map((level) => ({ variant: 'glass', 'glass-level': level }))),
};

/** A glass button and its open menu over a `glass-backdrop`, so the WebGL renderer draws both. */
export const Webgl: StoryObj = {
  tags: ['keyboard-exempt'],
  render: () => {
    define(GlassPopUpButton);
    const page = glassPage();
    page.setAttribute('style', 'position: relative; min-block-size: 320px;');
    const inner = document.createElement('div');
    inner.setAttribute('style', 'padding: var(--glass-space-content); padding-block-start: 120px;');
    const button = renderComponent('glass-pop-up-button', { variant: 'glass', value: 'Cherry' }, content());
    inner.append(button);
    withMenu(inner);
    page.append(inner);
    const host = button as HTMLElement & { updateComplete: Promise<unknown>; showMenu(): void };
    void host.updateComplete.then(() => requestAnimationFrame(() => host.showMenu()));
    return page;
  },
};

/** A native form with a pop-up button, a required one with no choice, a reset button and a submit button. Submit shows the FormData. */
export const InForm: StoryObj = {
  render: () => {
    define(GlassPopUpButton);
    const root = wrapper();
    const form = document.createElement('form');
    form.setAttribute('style', 'display: flex; flex-direction: column; gap: var(--glass-space-content, 12px); align-items: flex-start;');
    const button = renderComponent('glass-pop-up-button', { name: 'fruit', required: true, 'aria-label': 'Fruit' }, 'Fruit');
    const menu = buildMenu(ENTRIES, { label: 'Fruit' });
    menu.slot = 'menu';
    button.append(menu);
    form.append(button);
    const output = document.createElement('output');
    output.setAttribute('style', 'font: var(--glass-font-footnote, 13px/1.3 system-ui);');
    const show = () => {
      output.textContent = [...new FormData(form).entries()].map(([key, value]) => `${key}=${String(value)}`).join('&') || '(no data)';
    };
    form.addEventListener('input', show);
    form.addEventListener('change', show);
    form.addEventListener('reset', () => queueMicrotask(show));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      show();
    });
    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.textContent = 'Submit';
    const reset = document.createElement('button');
    reset.type = 'reset';
    reset.textContent = 'Reset';
    // Token colours, so the label reads in light and dark (the browser's own button colours do not follow the toolbar scheme).
    for (const native of [submit, reset]) {
      native.setAttribute('style', 'color: var(--glass-color-label); background: var(--glass-color-background-secondary); border: 1px solid var(--glass-color-label-tertiary); border-radius: 6px; padding: 4px 10px; font: inherit;');
    }
    form.append(submit, reset, output);
    root.append(form);
    void customElements.whenDefined('glass-pop-up-button').then(() => requestAnimationFrame(show));
    return root;
  },
};

/** The menu open on the selected item. macOS puts that row over the button; iOS opens below it. An open menu takes focus, so the keyboard run skips this page. */
export const Open: StoryObj = {
  tags: ['keyboard-exempt'],
  render: () => {
    define(GlassPopUpButton);
    const root = document.createElement('div');
    root.setAttribute('style', `${BACKDROP} min-block-size: 320px; padding-block-start: 120px;`);
    const button = renderComponent('glass-pop-up-button', { variant: 'glass', value: 'Cherry' }, content());
    root.append(button);
    withMenu(root);
    const host = button as HTMLElement & { updateComplete: Promise<unknown>; showMenu(): void };
    void host.updateComplete.then(() => requestAnimationFrame(() => host.showMenu()));
    return root;
  },
};
