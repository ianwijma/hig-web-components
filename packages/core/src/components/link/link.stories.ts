import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { define } from '../../define';
import type { GlassSettings } from '../../config/settings';
import { configure } from '../../config/store';
import { defaultStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { holdFocus, holdHover, holdPress } from '../../../../../stories/press';
import { GlassLink } from './link';

const meta: Meta = {
  title: 'Components/Link',
  component: 'glass-link',
  tags: ['autodocs', 'focusable'],
};
export default meta;

type Row = ComponentStories['states'][number];

/** One States row. `hold` keeps a pressed, hovered or focused look for the screenshot. */
function row(name: string, attributes: Record<string, string | boolean>, hold?: 'press' | 'hover' | 'focus'): Row {
  return { name, attributes: { href: '#example', ...attributes, ...(hold ? { 'data-hold': hold } : {}) } };
}

const stories: ComponentStories = {
  tag: 'glass-link',
  register: () => define(GlassLink),
  args: { href: '#example', underline: 'auto' },
  content: 'Learn more',
  states: [
    row('rest', {}),
    row('hover', {}, 'hover'),
    // The pressed link dims its text on purpose (`--glass-opacity-pressed`); the visual suite's axe list skips colour contrast for it only.
    row('pressed', {}, 'press'),
    // Only one element can hold focus per page: this is the page's one focus row.
    row('focus-visible', {}, 'focus'),
    row('underline auto (standalone: none)', { underline: 'auto' }),
    row('underline none', { underline: 'none' }),
    row('underline hover (hovered)', { underline: 'hover' }, 'hover'),
    row('underline always', { underline: 'always' }),
    row('no href (plain text)', { href: false }),
    row('opens in a new tab', { target: '_blank', rel: 'noopener' }),
    row('download', { download: 'file.txt' }),
    row('RTL', { dir: 'rtl' }),
  ],
};

/** `holdPress` and `holdFocus` need the inner `<a>`, which exists after the first render. */
async function whenRendered(link: HTMLElement, hold: (inner: HTMLAnchorElement) => Promise<void>): Promise<void> {
  await (link as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
  await hold(link.shadowRoot!.querySelector('a')!);
}

/** Starts the held press, hover and focus rows after the template built them. */
function decorateStates(root: HTMLElement): HTMLElement {
  for (const link of root.querySelectorAll<HTMLElement>('glass-link')) {
    const hold = link.dataset.hold;
    if (hold === 'press') void whenRendered(link, holdPress);
    if (hold === 'hover') void holdHover(link);
    if (hold === 'focus') void whenRendered(link, (inner) => holdFocus(inner));
  }
  return root;
}

const states = statesStory(stories);

/** Rest, hover, pressed, focus, the four underlines, no href, a new tab, a download and right-to-left text. */
export const States: StoryObj = {
  ...states,
  render: (args, context) => decorateStates((states.render as (a: unknown, c: unknown) => HTMLElement)(args, context)),
};

const defaultLink = defaultStory(stories);

/** One link on the system background, so the text contrast is judged against the real page colour in dark too. */
export const Default: StoryObj = {
  ...defaultLink,
  render: (args, context) => {
    const root = document.createElement('div');
    root.setAttribute('style', 'display: inline-block; padding: var(--glass-space-content); background: var(--glass-color-background);');
    root.append((defaultLink.render as (a: unknown, c: unknown) => HTMLElement)(args, context));
    return root;
  },
};

/** The link takes the font of its surroundings, so the sizes are the text styles around it. iOS and macOS by three text styles. */
export const Sizes: StoryObj = {
  render: () => {
    stories.register?.();
    const root = document.createElement('div');
    root.className = 'glass-story';
    root.setAttribute('style', 'padding: var(--glass-space-content); background: var(--glass-color-background); display: grid; grid-template-columns: repeat(3, max-content); gap: var(--glass-space-content);');
    for (const platform of ['ios', 'macos']) {
      for (const style of ['footnote', 'body', 'title-2']) {
        const link = document.createElement('glass-link');
        link.setAttribute('href', '#example');
        link.setAttribute('platform', platform);
        link.setAttribute('style', `font-size: var(--glass-font-${style}-size); line-height: var(--glass-font-${style}-line-height);`);
        link.textContent = `${platform} ${style}`;
        root.append(link);
      }
    }
    return root;
  },
};

/** A link inside a sentence, wrapping over two lines, with the four underlines (`auto` underlines it in running text). */
export const InText: StoryObj = {
  render: () => {
    stories.register?.();
    const root = document.createElement('div');
    root.setAttribute(
      'style',
      'max-inline-size: 280px; padding: var(--glass-space-content); background: var(--glass-color-background); color: var(--glass-color-label); font: var(--glass-font-body-weight) var(--glass-font-body-size) / var(--glass-font-body-line-height) var(--glass-font-sans);',
    );
    root.innerHTML = ['auto', 'none', 'hover', 'always']
      .map((underline) => `<p>Read the <glass-link href="#example" underline="${underline}">terms of use and the privacy notice</glass-link> before you continue. (underline ${underline})</p>`)
      .join('');
    return root;
  },
};

/** A strong underline under every link. The setting is global, so the mode is its own story. */
function modesStory(modes: Partial<GlassSettings>): StoryObj {
  return {
    render: () => {
      stories.register?.();
      configure(modes);
      const root = document.createElement('div');
      root.setAttribute('style', 'padding: var(--glass-space-content); background: var(--glass-color-background);');
      root.innerHTML = '<glass-link href="#example">Learn more</glass-link>';
      return root;
    },
  };
}

/** Increase Contrast: the link is always underlined. */
export const AccessibilityIncreaseContrast = modesStory({ contrast: 'more' });
