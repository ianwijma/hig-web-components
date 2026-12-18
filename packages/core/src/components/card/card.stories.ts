import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { defaultStory, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { holdFocus, holdHover, holdPress } from '../../../../../stories/press';
import { GlassCard } from './card';

const meta: Meta = {
  title: 'Components/Card (extra)',
  component: 'glass-card',
  tags: ['autodocs'],
};
export default meta;

type Row = ComponentStories['states'][number];

const WIDE = 'inline-size: 220px';
const CONTENT = '<strong>Pro plan</strong><br />Unlimited projects and priority support.';

/** One States row. `hold` keeps a pressed, hovered or focused look for the screenshot. */
function row(name: string, attributes: Record<string, string | boolean>, hold?: 'press' | 'hover' | 'focus'): Row {
  return { name, attributes: { style: WIDE, ...attributes, ...(hold ? { 'data-hold': hold } : {}) } };
}

// A card is not glass, so there are no renderer rows. Light and dark come from the toolbar.
const stories: ComponentStories = {
  tag: 'glass-card',
  register: () => define(GlassCard),
  args: {},
  content: CONTENT,
  states: [
    row('rest', {}),
    // PROVISIONAL (S18-o): the card link.
    row('link: rest', { href: '#example' }),
    row('link: hover', { href: '#example' }, 'hover'),
    row('link: pressed', { href: '#example' }, 'press'),
    // Only one element can hold focus per page: this is the page's one focus row.
    row('link: focus-visible', { href: '#example' }, 'focus'),
    row('link: new tab', { href: '#example', target: '_blank', rel: 'noopener' }),
    row('RTL', { dir: 'rtl' }),
  ],
};

/** `holdPress` and `holdFocus` need the inner `<a>`, which exists after the first render. */
async function whenRendered(card: HTMLElement, hold: (inner: HTMLAnchorElement) => Promise<void>): Promise<void> {
  await (card as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
  const inner = card.shadowRoot!.querySelector('a');
  if (inner) await hold(inner);
}

/** Starts the held press, hover and focus rows after the template built them. */
function decorateStates(root: HTMLElement): HTMLElement {
  for (const card of root.querySelectorAll<HTMLElement>('glass-card')) {
    const hold = card.dataset.hold;
    if (hold === 'press') void whenRendered(card, holdPress);
    if (hold === 'hover') void holdHover(card);
    if (hold === 'focus') void whenRendered(card, (inner) => holdFocus(inner));
  }
  return root;
}

const states = statesStory(stories);

/** Rest, the card link at rest, hovered, pressed and focused, a new tab and right-to-left text. */
export const States: StoryObj = {
  ...states,
  // Only this story has card links (a Tab stop); the others show a plain card.
  tags: ['focusable'],
  render: (args, context) => decorateStates((states.render as (a: unknown, c: unknown) => HTMLElement)(args, context)),
};

export const Default = defaultStory(stories);

/** iOS and macOS rows by three widths. */
export const Sizes = sizesStory({
  ...stories,
  args: {},
  sizes: { attribute: 'style', values: ['inline-size: 160px', 'inline-size: 220px', 'inline-size: 300px'] },
});

/** The card under a global accessibility mode. The mode is global, so each is its own story. */
function modeStory(modes: Parameters<typeof configure>[0]): StoryObj {
  return {
    render: () => {
      define(GlassCard);
      configure(modes);
      const card = document.createElement('glass-card');
      card.setAttribute('style', WIDE);
      card.innerHTML = CONTENT;
      return card;
    },
  };
}

/** Increase Contrast: the card has a thin outline. */
export const AccessibilityIncreaseContrast = modeStory({ contrast: 'more' });

/** Reduce Transparency: the card fill is already opaque. */
export const AccessibilityReducedTransparency = modeStory({ transparency: 'reduced' });
