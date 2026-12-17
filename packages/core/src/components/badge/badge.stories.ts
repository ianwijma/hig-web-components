import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { tablerHome } from '../../icons/tabler.generated';
import { defaultStory, renderComponent, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassButton } from '../button/button';
import { GlassSvgIcon } from '../svg-icon/svg-icon';
import { GlassBadge } from './badge';

const meta: Meta = {
  title: 'Components/Badge',
  component: 'glass-badge',
  tags: ['autodocs'],
};
export default meta;

/** The home icon as markup (the story rows are plain markup, so the icon is an inline `<svg>`). */
const ICON = `<glass-svg-icon text-style="title-1"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${tablerHome.nodes
  .map(([tag, attributes]) => `<${tag} ${Object.entries(attributes as Record<string, string>).map(([name, value]) => `${name}="${value}"`).join(' ')}></${tag}>`)
  .join('')}</svg></glass-svg-icon>`;

type Row = ComponentStories['states'][number];

/** One States row: a badge with the given attributes, on the icon when `icon` is set. A dot has no text, so it gets aria-hidden. */
function row(name: string, attributes: Record<string, string | boolean>, icon = false): Row {
  const dot = attributes.count === undefined && attributes.text === undefined && attributes.label === undefined;
  return {
    name,
    attributes: { ...(dot ? { 'aria-hidden': 'true' } : {}), ...attributes },
    properties: icon ? { innerHTML: ICON } : {},
  };
}

// No glass in a badge, so there are no renderer rows. Light and dark come from the toolbar.
const stories: ComponentStories = {
  tag: 'glass-badge',
  register: () => define(GlassBadge, GlassSvgIcon, GlassButton),
  args: { count: 3, label: '3 unread messages' },
  states: [
    row('count 3', { count: '3', label: '3 unread messages' }),
    row('count 28', { count: '28', label: '28 unread messages' }),
    row('count 120 (99+)', { count: '120', label: 'More than 99 unread messages' }),
    row('max 9, count 12', { count: '12', max: '9', label: 'More than 9 unread messages' }),
    row('text', { text: 'New', label: 'New' }),
    row('dot', {}),
    row('plain 12', { count: '12', variant: 'plain', label: '12 items' }),
    row('plain dot', { variant: 'plain' }),
    row('RTL on icon', { count: '3', dir: 'rtl', label: '3 unread messages' }, true),
    row('on icon 3', { count: '3', label: '3 unread messages' }, true),
    row('on icon 28', { count: '28', label: '28 unread messages' }, true),
    row('on icon 99+', { count: '120', label: 'More than 99 unread messages' }, true),
    row('dot on icon', {}, true),
    row('empty (count 0)', { count: '0', label: 'No unread messages' }, true),
  ],
  sizes: { attribute: 'size', values: ['small', 'medium', 'large'] },
};

export const Default = defaultStory(stories);
export const States = statesStory(stories);
const sizes = sizesStory({ ...stories, args: { count: 12, label: '12 unread messages' } });
export const Sizes = sizes;

/** Increase Contrast: the sizes under the global contrast mode, so the mode is its own story. */
export const AccessibilityIncreaseContrast: StoryObj = {
  ...sizes,
  render: (args, context) => {
    stories.register?.();
    configure({ contrast: 'more' });
    return (sizes.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
  },
};

/** A badge over a button: icon only and with a short label. The badge sits on the top end corner of the control. */
export const Overlay: StoryObj = {
  render: () => {
    stories.register?.();
    const root = document.createElement('div');
    root.style.cssText = 'display: flex; gap: var(--glass-space-content); padding: var(--glass-space-content); background: var(--glass-color-background);';
    const iconOnly = renderComponent('glass-badge', { count: '3', label: '3 unread messages' }, undefined, {
      innerHTML: `<glass-button type="button" variant="bordered" aria-label="Messages">${ICON}</glass-button>`,
    });
    const labelled = renderComponent('glass-badge', { count: '12', label: '12 unread messages' }, undefined, {
      innerHTML: '<glass-button type="button" variant="bordered">Inbox</glass-button>',
    });
    root.append(iconOnly, labelled);
    return root;
  },
};
