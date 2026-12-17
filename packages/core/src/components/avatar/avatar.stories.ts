import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { defaultStory, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassAvatar } from './avatar';

const meta: Meta = {
  title: 'Components/Avatar',
  component: 'glass-avatar',
  tags: ['autodocs'],
};
export default meta;

/** A local picture (a data URL, no network): a gradient with a round head and shoulders. */
const PHOTO = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9f0a"/><stop offset="1" stop-color="#5e5ce6"/></linearGradient></defs><rect width="96" height="96" fill="url(#g)"/><circle cx="48" cy="38" r="16" fill="white" fill-opacity="0.9"/><path d="M16 96c0-20 14-32 32-32s32 12 32 32z" fill="white" fill-opacity="0.9"/></svg>',
)}`;
/** A source that cannot be decoded, so the picture takes the error path and the initials stay. */
const BROKEN = 'data:image/png;base64,AAAA';

const NAMES = ['Ian van Wijma', 'Anna Becker', 'Ilker Yilmaz', 'Maria Garcia', 'Wei Zhang', 'Sam Okafor', 'Priya Nair', 'Lars Eriksen', 'Zoe Martin', 'Omar Haddad', 'Nina Petrova', 'Kofi Mensah'];

// No glass in an avatar, so there are no renderer rows. Light and dark come from the toolbar.
const stories: ComponentStories = {
  tag: 'glass-avatar',
  register: () => define(GlassAvatar),
  args: { name: 'Ian van Wijma', size: 'large' },
  states: [
    { name: 'image', attributes: { name: 'Ian van Wijma', src: PHOTO, size: 'large' } },
    { name: 'initials (two words)', attributes: { name: 'Ian van Wijma', size: 'large' } },
    { name: 'one word', attributes: { name: 'Anna', size: 'large' } },
    { name: 'CJK', attributes: { name: '李小龙', size: 'large' } },
    { name: 'emoji name', attributes: { name: '🙂 Ian', size: 'large' } },
    { name: 'initials attribute', attributes: { name: 'Ian van Wijma', initials: 'IvW', size: 'large' } },
    { name: 'no name (glyph)', attributes: { label: 'Unknown person', size: 'large' } },
    { name: 'failing src (initials stay)', attributes: { name: 'Ian van Wijma', src: BROKEN, size: 'large' } },
    ...NAMES.map((name) => ({ name: `tint name: ${name}`, attributes: { name, tint: 'name', size: 'large' } })),
    { name: 'tint name, no name (grey)', attributes: { label: 'Unknown person', tint: 'name', size: 'large' } },
    { name: 'size 72 px', attributes: { name: 'Ian van Wijma', size: '72' } },
    { name: 'RTL', attributes: { name: 'علي أحمد', dir: 'rtl', size: 'large' } },
    { name: 'motion none', attributes: { name: 'Ian van Wijma', src: PHOTO, motion: 'none', size: 'large' } },
  ],
};

export const Default = defaultStory(stories);
export const States = statesStory(stories);
/** Sizes: the three names on iOS and on macOS. */
const sizes = sizesStory({
  ...stories,
  args: { name: 'Ian van Wijma', tint: 'name' },
  sizes: { attribute: 'size', values: ['small', 'medium', 'large'] },
});
export const Sizes = sizes;

/** Increase Contrast: the sizes under the global contrast mode (the 1 px ring), so the mode is its own story. */
export const AccessibilityIncreaseContrast: StoryObj = {
  ...sizes,
  render: (args, context) => {
    stories.register?.();
    configure({ contrast: 'more' });
    return (sizes.render as unknown as (a: unknown, c: unknown) => HTMLElement)(args, context);
  },
};
