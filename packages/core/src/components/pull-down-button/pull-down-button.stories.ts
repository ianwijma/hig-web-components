import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { GLASS_LEVELS } from '../../config/settings';
import { configure } from '../../config/store';
import { define } from '../../define';
import { tablerCopy, tablerDotsCircleHorizontal, tablerShare, tablerTrash } from '../../icons/tabler.generated';
import { BAND_BACKGROUND, glassPage } from '../../../../../stories/glass-page';
import { buildMenu, type Entry } from '../../../../../stories/menu-cell';
import { defaultStory, renderComponent, sizesStory, statesStory, wrapper, type ComponentStories } from '../../../../../stories/template';
import { GlassPullDownButton } from './pull-down-button';

const meta: Meta = {
  title: 'Components/Pull-down button',
  component: 'glass-pull-down-button',
  tags: ['autodocs', 'focusable'],
};
export default meta;

/** The menu of the stories: a few actions, a destructive one in its own section. */
const ENTRIES: Entry[] = [
  { label: 'Copy', icon: tablerCopy },
  { label: 'Share', icon: tablerShare },
  { section: [{ label: 'Delete', icon: tablerTrash, destructive: true }] },
];

const BACKDROP = `padding: var(--glass-space-content); ${BAND_BACKGROUND} color: var(--glass-color-label);`;

/** The button content: its label and its menu. The menu is built from the data of the menu stories (`stories/menu-cell.ts`). */
function content(label: string, menuLabel = label): string {
  // The template sets `innerHTML`; the menu is a built element, so the content is a placeholder replaced by `withMenu`.
  return `${label}<template data-menu="${menuLabel}"></template>`;
}

/** Puts a built `glass-menu` in every button that has the placeholder. */
function withMenu(root: HTMLElement): HTMLElement {
  for (const holder of root.querySelectorAll<HTMLTemplateElement>('template[data-menu]')) {
    const menu = buildMenu(ENTRIES, { label: holder.dataset.menu ?? '' });
    menu.slot = 'menu';
    holder.replaceWith(menu);
  }
  return root;
}

const stories: ComponentStories = {
  tag: 'glass-pull-down-button',
  register: () => define(GlassPullDownButton),
  args: { variant: 'bordered', 'button-role': 'normal', 'control-size': 'medium', disabled: false, loading: false },
  content: content('Actions'),
  states: [
    { name: 'default', attributes: {} },
    { name: 'bordered', attributes: { variant: 'bordered' } },
    { name: 'borderless', attributes: { variant: 'borderless' } },
    { name: 'bordered-tinted', attributes: { variant: 'bordered-tinted' } },
    { name: 'bordered-prominent', attributes: { variant: 'bordered-prominent' } },
    { name: 'glass', attributes: { variant: 'glass', 'data-backdrop': '' } },
    { name: 'glass-prominent', attributes: { variant: 'glass-prominent', 'data-backdrop': '' } },
    { name: 'destructive', attributes: { variant: 'bordered', 'button-role': 'destructive' } },
    { name: 'disabled', attributes: { disabled: true } },
    { name: 'loading', attributes: { loading: true } },
    { name: 'RTL', attributes: { dir: 'rtl' } },
  ],
};

/** Puts the glass rows on a backdrop, and a built menu in every button. */
function decorate(root: HTMLElement): HTMLElement {
  withMenu(root);
  for (const button of root.querySelectorAll<HTMLElement>('glass-pull-down-button[data-backdrop]')) {
    const holder = document.createElement('div');
    holder.setAttribute('style', `${BACKDROP} display: inline-block;`);
    button.replaceWith(holder);
    holder.append(button);
  }
  return root;
}

const states = statesStory(stories);

/** Every look, a destructive role, disabled, loading and right-to-left. The default look follows the platform (macOS bordered, iOS borderless). */
export const States: StoryObj = {
  ...states,
  render: (args, context) => decorate((states.render as (a: unknown, c: unknown) => HTMLElement)(args, context)),
};

const defaultButton = defaultStory(stories);

/** One pull-down button on the page background. Click it, or press Enter, Space or the arrow keys, to open the menu. */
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

/** The menu open under its button. An open menu takes focus and Tab closes it, so the keyboard run skips this page. */
export const Open: StoryObj = {
  tags: ['keyboard-exempt'],
  render: () => {
    define(GlassPullDownButton);
    const root = document.createElement('div');
    root.setAttribute('style', `${BACKDROP} min-block-size: 280px;`);
    const button = renderComponent('glass-pull-down-button', { variant: 'glass' }, content('Actions'));
    root.append(button);
    withMenu(root);
    const host = button as HTMLElement & { updateComplete: Promise<unknown>; showMenu(): void };
    void host.updateComplete.then(() => requestAnimationFrame(() => host.showMenu()));
    return root;
  },
};

/** Buttons on the backdrop under one global mode or in every glass level. */
function looks(cells: Record<string, string | boolean>[]): HTMLElement {
  define(GlassPullDownButton);
  const root = document.createElement('div');
  root.setAttribute('style', `${BACKDROP} display: grid; grid-template-columns: repeat(3, max-content); gap: var(--glass-space-content);`);
  for (const attributes of cells) root.append(renderComponent('glass-pull-down-button', attributes, content('Actions')));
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
    define(GlassPullDownButton);
    const page = glassPage();
    page.setAttribute('style', 'position: relative; min-block-size: 320px;');
    const inner = document.createElement('div');
    inner.setAttribute('style', 'padding: var(--glass-space-content);');
    const button = renderComponent('glass-pull-down-button', { variant: 'glass' }, content('Actions'));
    inner.append(button);
    withMenu(inner);
    page.append(inner);
    const host = button as HTMLElement & { updateComplete: Promise<unknown>; showMenu(): void };
    void host.updateComplete.then(() => requestAnimationFrame(() => host.showMenu()));
    return page;
  },
};

/** An icon-only button: an ellipsis in the `icon` slot, no indicator, and the `label` is its name. */
export const IconOnly: StoryObj = {
  render: () => {
    define(GlassPullDownButton);
    const root = wrapper();
    for (const variant of ['bordered', 'borderless', 'glass'] as const) {
      const button = renderComponent('glass-pull-down-button', { variant, label: `More (${variant})` });
      const icon = document.createElement('glass-tabler-icon') as HTMLElement & { icon?: unknown };
      icon.slot = 'icon';
      icon.icon = tablerDotsCircleHorizontal;
      const menu = buildMenu(ENTRIES, { label: 'More' });
      menu.slot = 'menu';
      button.append(icon, menu);
      if (variant === 'glass') {
        const holder = document.createElement('div');
        holder.setAttribute('style', `${BACKDROP} display: inline-block;`);
        holder.append(button);
        root.append(holder);
      } else root.append(button);
    }
    return root;
  },
};
