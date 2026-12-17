import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { configure } from '../../config/store';
import { define } from '../../define';
import { tablerSparkles } from '../../icons/tabler.generated';
import { renderComponent } from '../../../../../stories/template';
import { holdTipClose, tipCloseHoldStyle } from '../../../../../stories/tip-close';
import { GlassButton } from '../button/button';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { GlassInlineTip } from './inline-tip';

const meta: Meta = {
  title: 'Components/Inline tip',
  component: 'glass-inline-tip',
  tags: ['autodocs'],
};
export default meta;

const register = (): void => define(GlassInlineTip, GlassButton, GlassTablerIcon);

const TITLE = 'Try the new search';
const MESSAGE = 'Search all your albums at once, by place, person or date.';
const LONG_MESSAGE =
  'Search all your albums at once, by place, person or date. Results update while you type, and the people you search for most often are suggested first.';

type Hold = 'hover' | 'press' | 'focus';

/** The plain page of the story, like `.glass-story` of the template (which only the template stories get): its own background and text colour, so the dark scheme reads. */
const PAGE =
  'padding: var(--glass-space-content); background: var(--glass-color-background); color: var(--glass-color-label); font: var(--glass-font-body-weight) var(--glass-font-footnote-size) / var(--glass-font-footnote-line-height) var(--glass-font-sans);';

/** What a tip shows. A part that is `false` is left out, so its slot is empty. */
interface TipContent {
  icon?: boolean;
  title?: string | false;
  message?: string | false;
  actions?: boolean;
}

/** Builds an inline tip with the given parts. */
function buildTip(attributes: Record<string, string | boolean>, content: TipContent = {}): GlassInlineTip {
  register();
  const tip = renderComponent('glass-inline-tip', attributes) as GlassInlineTip;
  if (content.icon !== false) {
    const icon = document.createElement('glass-tabler-icon') as GlassTablerIcon;
    icon.slot = 'icon';
    icon.icon = tablerSparkles;
    icon.setAttribute('aria-hidden', 'true');
    tip.append(icon);
  }
  if (content.title !== false) {
    const title = document.createElement('span');
    title.slot = 'title';
    title.textContent = content.title ?? TITLE;
    tip.append(title);
  }
  if (content.message !== false) tip.append(document.createTextNode(content.message ?? MESSAGE));
  if (content.actions !== false) {
    for (const label of ['Learn more', 'Not now']) {
      tip.append(renderComponent('glass-button', { slot: 'actions', variant: 'borderless', type: 'button', 'control-size': 'small' }, label));
    }
  }
  return tip;
}

/** Holds the hover, pressed or focus look of the close button of a tip. */
function holdClose(tip: GlassInlineTip, hold: Hold): void {
  void holdTipClose(tip, hold);
}

interface Cell {
  label: string;
  attributes?: Record<string, string | boolean>;
  content?: TipContent;
  dir?: 'rtl';
  hold?: Hold;
}

/** One labelled tip. */
function cell(options: Cell): HTMLElement {
  const root = document.createElement('div');
  root.setAttribute('style', 'inline-size: 360px; flex: none;');
  if (options.dir) root.dir = options.dir;
  const label = document.createElement('div');
  label.className = 'glass-story-label';
  label.textContent = options.label;
  label.style.marginBlockEnd = 'calc(var(--glass-space-content) / 2)';
  // Each tip is a landmark named by its title, and landmarks of one kind need different names on a page.
  const given = options.content?.title;
  const tip = buildTip(options.attributes ?? {}, { ...options.content, title: given === false ? false : `${given ?? TITLE} (${options.label})` });
  root.append(label, tip);
  if (options.hold) holdClose(tip, options.hold);
  return root;
}

/** A page of cells on the plain page background. */
function page(cells: HTMLElement[], columns = 2): HTMLElement {
  register();
  const root = document.createElement('div');
  root.className = 'glass-story';
  root.setAttribute('style', `${PAGE} display: grid; grid-template-columns: repeat(${columns}, max-content); gap: var(--glass-space-content); align-items: start;`);
  root.append(tipCloseHoldStyle(), ...cells);
  return root;
}

/** Default: the tip is shown. The X (or a button) hides it, and the second button shows it again. Edit the close label. */
export const Default: StoryObj = {
  args: { closeLabel: 'Close' },
  tags: ['focusable'],
  render: (args) => {
    register();
    const root = document.createElement('div');
    root.className = 'glass-story';
    root.setAttribute('style', `${PAGE} inline-size: 360px;`);
    const tip = buildTip({ 'close-label': String(args.closeLabel) });
    const show = renderComponent('glass-button', { variant: 'bordered', type: 'button', 'control-size': 'small' }, 'Show the tip again');
    show.addEventListener('click', () => tip.show());
    show.style.marginBlockStart = 'var(--glass-space-content)';
    root.append(tip, show);
    return root;
  },
};

/** Every state of an inline tip: icon or not, actions or not, title only, dismissed, and the close button at hover, pressed and focus. */
export const States: StoryObj = {
  tags: ['focusable'],
  render: () =>
    page([
      cell({ label: 'icon, title, message, actions' }),
      cell({ label: 'no icon', content: { icon: false } }),
      cell({ label: 'no actions', content: { actions: false } }),
      cell({ label: 'title only', content: { icon: false, message: false, actions: false } }),
      cell({ label: 'long message', content: { message: LONG_MESSAGE } }),
      cell({ label: 'message only', content: { icon: false, title: false, actions: false } }),
      cell({ label: 'dismissed (hidden): nothing below', attributes: { hidden: true } }),
      cell({ label: 'close hover', hold: 'hover' }),
      cell({ label: 'close pressed', hold: 'press' }),
      // Only one element can hold focus per page: this is the page's one focus row.
      cell({ label: 'close focus-visible', hold: 'focus' }),
    ]),
};

/** The same tip on iOS and on macOS: padding, gap and icon size come from the tokens of the platform. */
export const Sizes: StoryObj = {
  render: () =>
    page(
      [
        cell({ label: 'ios', attributes: { platform: 'ios' } }),
        cell({ label: 'macos', attributes: { platform: 'macos' } }),
        cell({ label: 'ios, long message', attributes: { platform: 'ios' }, content: { message: LONG_MESSAGE } }),
        cell({ label: 'macos, long message', attributes: { platform: 'macos' }, content: { message: LONG_MESSAGE } }),
      ],
      2,
    ),
};

/** Right to left: the icon is at the right and the close button at the left. */
export const RTL: StoryObj = {
  render: () => {
    const content: TipContent = { title: 'جرّب البحث الجديد', message: 'ابحث في كل ألبوماتك دفعة واحدة، بالمكان أو الشخص أو التاريخ.' };
    return page([cell({ label: 'rtl', dir: 'rtl', content }), cell({ label: 'rtl, no icon', dir: 'rtl', content: { ...content, icon: false } })], 2);
  },
};

/** Dark colour scheme. */
export const Dark: StoryObj = {
  render: () => {
    const root = page([cell({ label: 'dark' }), cell({ label: 'dark, no icon', content: { icon: false } })], 2);
    root.style.colorScheme = 'dark';
    root.style.background = 'var(--glass-color-background)';
    return root;
  },
};

/** Increase Contrast: the card gets a border. */
export const AccessibilityIncreaseContrast: StoryObj = {
  render: () => {
    register();
    configure({ contrast: 'more' });
    return page([cell({ label: 'increase contrast' })], 1);
  },
};

/** Forced colours cannot be set from a story. The card is `Canvas` with a 1px `CanvasText` border; the browser test checks it. */
export const AccessibilityForcedColours: StoryObj = {
  render: () => page([cell({ label: 'forced colours: emulate it in the browser tools to see the border' })], 1),
};
