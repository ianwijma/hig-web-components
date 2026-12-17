import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { defaultStory, sizesStory, statesStory, type ComponentStories } from '../../../../../stories/template';
import { GlassImage } from './image';

const meta: Meta = {
  title: 'Components/Image',
  component: 'glass-image',
  tags: ['autodocs'],
};
export default meta;

/** A local picture (a data URL, no network): a diagonal gradient with a sun, `width` x `height` px. */
function picture(from: string, to: string, width = 320, height = 200): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="${width}" height="${height}" fill="url(#g)"/><circle cx="${width * 0.75}" cy="${height * 0.3}" r="${height * 0.15}" fill="white" fill-opacity="0.85"/><rect x="0" y="${height * 0.75}" width="${width}" height="${height * 0.25}" fill="black" fill-opacity="0.25"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const SRC = picture('#ff9f0a', '#5e5ce6');
/** A source that cannot be decoded, so the image takes the error path. */
const BROKEN = 'data:image/png;base64,AAAA';
const LONG_ALT = 'A very long description of a picture that never arrived, long enough to need many lines and an unbroken Supercalifragilisticexpialidocious word '.repeat(2);
const BOX ='inline-size: 160px; block-size: 100px;';
/** A picture that is in the image cache before the story renders, for the `cached` row (spec 5.4: shown at once, no placeholder, no fade). */
const CACHED = picture('#bf5af2', '#30d158', 321, 201);
if (typeof Image !== 'undefined') new Image().src = CACHED;

/*
 * The `loading` row needs a source that never finishes, without a network request (an open request would keep the
 * visual runner from reaching "network idle"). A lazy image that sits far outside the viewport is never asked for, so the
 * image stays in its loading state: the same on every engine, every run.
 */
if (typeof document !== 'undefined') {
  const style = document.createElement('style');
  style.textContent = 'glass-image.story-stalled::part(image) { translate: -100000px 0; }';
  document.head.append(style);
}

// No glass in an image, so there are no renderer rows. Light and dark come from the toolbar.
const stories: ComponentStories = {
  tag: 'glass-image',
  register: () => define(GlassImage),
  args: { src: SRC, alt: 'A gradient with a sun', width: 320, height: 200, radius: 'medium' },
  states: [
    { name: 'loading (slow source)', attributes: { src: SRC, alt: 'A picture that is still loading', loading: 'lazy', class: 'story-stalled', style: BOX } },
    { name: 'loaded', attributes: { src: SRC, alt: 'A gradient with a sun', width: '320', height: '200', style: BOX } },
    { name: 'cached', attributes: { src: CACHED, alt: 'A picture that was cached', width: '321', height: '201', style: BOX } },
    { name: 'no source', attributes: { alt: 'Nothing yet', style: BOX } },
    { name: 'error', attributes: { src: BROKEN, alt: 'A picture that failed to load', style: BOX } },
    { name: 'error, decorative (icon)', attributes: { src: BROKEN, alt: '', style: BOX } },
    { name: 'error, fallback icon', attributes: { src: BROKEN, alt: 'A picture that failed to load', fallback: 'icon', style: BOX } },
    { name: 'error, tiny box, long alt', attributes: { src: BROKEN, alt: LONG_ALT, style: 'inline-size: 40px; block-size: 40px;' } },
    { name: 'error, tiny box, icon', attributes: { src: BROKEN, alt: '', style: 'inline-size: 24px; block-size: 24px;' } },
    { name: 'error, RTL', attributes: { src: BROKEN, alt: 'A picture that failed to load', dir: 'rtl', style: BOX } },
    { name: 'decorative (alt="")',attributes: { src: SRC, alt: '', style: BOX } },
    ...(['fill', 'contain', 'cover', 'none', 'scale-down'] as const).map((fit) => ({
      name: `fit ${fit}`,
      attributes: { src: picture('#30d158', '#0a84ff', 120, 120), alt: `Fit ${fit}`, fit, style: BOX },
    })),
    { name: 'position top', attributes: { src: picture('#30d158', '#0a84ff', 120, 240), alt: 'Position top', fit: 'cover', position: 'top', style: BOX } },
    { name: 'radius capsule', attributes: { src: SRC, alt: 'Capsule', radius: 'capsule', style: BOX } },
    { name: 'radius 24 (px)', attributes: { src: SRC, alt: 'Radius 24', radius: '24', style: BOX } },
    { name: 'RTL', attributes: { src: SRC, alt: 'Right to left', dir: 'rtl', radius: 'medium', style: BOX } },
    { name: 'motion none', attributes: { src: SRC, alt: 'No fade', motion: 'none', style: BOX } },
  ],
};

export const Default = defaultStory(stories);
export const States = statesStory(stories);
/** Sizes: the radius names, one column each, on iOS and on macOS. */
const sizes = sizesStory({
  ...stories,
  args: { src: SRC, alt: 'A gradient with a sun', style: 'inline-size: 72px; block-size: 72px;' },
  sizes: { attribute: 'radius', values: ['control', 'field', 'menu', 'popover', 'sheet', 'alert', 'small', 'medium', 'large'] },
});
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
