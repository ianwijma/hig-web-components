import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { define } from '../../define';
import { tablerBell } from '../../icons/tabler.generated';
import { GlassList } from '../list/list';
import { GlassListSection } from '../list-section/list-section';
import { GlassSwitch } from '../switch/switch';
import { GlassSlider } from '../slider/slider';
import { GlassStepper } from '../stepper/stepper';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { GlassTextField } from '../text-field/text-field';
import { GlassFormRow } from './form-row';

const meta: Meta = {
  title: 'Components/Form row',
  component: 'glass-form-row',
  tags: ['autodocs'],
};
export default meta;

function register(): void {
  define(GlassList);
  define(GlassListSection);
  define(GlassFormRow);
  define(GlassSwitch);
  define(GlassSlider);
  define(GlassStepper);
  define(GlassTextField);
  define(GlassTablerIcon);
}

const PAGE =
  'display: grid; grid-template-columns: repeat(2, max-content); gap: var(--glass-space-content); padding: var(--glass-space-content); background: var(--glass-color-background); color: var(--glass-color-label); font: var(--glass-font-body-weight) var(--glass-font-footnote-size) / var(--glass-font-footnote-line-height) var(--glass-font-sans);';
/** The width of one list in a story grid. */
const WIDTH = 'inline-size: 340px;';

/** An element with attributes and text. */
function el(tag: string, attributes: Record<string, string | boolean> = {}, text?: string, slot?: string): HTMLElement {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === false) continue;
    element.setAttribute(name, value === true ? '' : value);
  }
  if (slot) element.setAttribute('slot', slot);
  if (text !== undefined) element.textContent = text;
  return element;
}

/** What a form row shows besides its label and control. */
interface RowOptions {
  help?: string;
  error?: string;
  attributes?: Record<string, string | boolean>;
}

/** A form row: a `<label>`, the control, and optional help and error. */
function formRow(label: string, control: HTMLElement, options: RowOptions = {}): HTMLElement {
  const row = el('glass-form-row', options.attributes);
  row.append(el('label', {}, label, 'label'), control);
  if (options.help) row.append(el('span', {}, options.help, 'help'));
  if (options.error) row.append(el('span', {}, options.error, 'error'));
  return row;
}

const input = (attributes: Record<string, string | boolean> = {}): HTMLElement => el('input', { type: 'text', ...attributes });

/** A list of rows with the given attributes. */
function list(attributes: Record<string, string | boolean>, rows: HTMLElement[]): HTMLElement {
  const element = el('glass-list', { style: WIDTH, 'aria-label': 'Form', variant: 'inset-grouped', ...attributes });
  element.append(...rows);
  return element;
}

/** A list section with a header: in an inset grouped list it draws the rounded, inset tile. */
function section(title: string, rows: HTMLElement[]): HTMLElement {
  const element = el('glass-list-section');
  element.append(el('span', {}, title, 'header'), ...rows);
  return element;
}

/** A labelled grid of cells. */
function grid(cells: { name: string; element: HTMLElement }[]): HTMLElement {
  register();
  const root = el('div', { style: PAGE });
  // The rows skip their paint while they are off screen (`content-visibility: auto`): the story lists are short and draw all.
  root.append(el('style', {}, 'glass-form-row { content-visibility: visible; }'));
  for (const cell of cells) {
    const wrapper = el('div');
    wrapper.append(el('div', {}, cell.name), cell.element);
    root.append(wrapper);
  }
  return root;
}

/** Unique ids for the controls of a story (axe: ids are unique on the page). */
let counter = 0;
const uid = (name: string): string => `${name}-${++counter}`;

/** A set of rows with a native text input, help and an error: the common case. */
function nameRows(): HTMLElement[] {
  return [
    formRow('Name', input({ id: uid('name'), name: 'name', value: 'Ada Lovelace' }), { help: 'As shown on your passport.' }),
    formRow('Email', input({ id: uid('email'), name: 'email', type: 'email', value: 'ada@' }), {
      attributes: { invalid: true },
      error: 'Enter a valid email address.',
    }),
  ];
}

/** The same rows with Arabic copy, for the right-to-left stories. */
function nameRowsArabic(): HTMLElement[] {
  return [
    formRow('الاسم', input({ id: uid('ar'), name: 'name', value: 'أحمد علي' }), { help: 'كما هو مكتوب في جواز السفر.' }),
    formRow('البريد الإلكتروني', input({ id: uid('ar'), name: 'email', type: 'email', value: 'ahmad@' }), {
      attributes: { invalid: true },
      error: 'أدخل عنوان بريد إلكتروني صالحًا.',
    }),
  ];
}

/** The simplest row: a label and a text input. Edit the attributes in the controls. */
export const Default: StoryObj = {
  args: { invalid: false, disabled: false },
  render: (args) => {
    register();
    const row = formRow('Name', input({ id: uid('default'), name: 'name' }), {
      help: 'As shown on your passport.',
      error: 'Enter your name.',
      attributes: { invalid: !!args.invalid, disabled: !!args.disabled },
    });
    return list({}, [row]);
  },
};

/** Help text, an invalid row with its error, a disabled row, and a right-to-left row. */
export const States: StoryObj = {
  render: () =>
    grid([
      {
        name: 'plain, help, invalid',
        element: list({ platform: 'ios' }, [
          formRow('Name', input({ id: uid('s'), value: 'Ada' })),
          formRow('City', input({ id: uid('s'), value: 'London' }), { help: 'Where you live now.' }),
          formRow('Email', input({ id: uid('s'), value: 'ada@' }), { attributes: { invalid: true }, error: 'Enter a valid email address.' }),
        ]),
      },
      {
        name: 'disabled',
        element: list({ platform: 'ios' }, [
          formRow('Name', input({ id: uid('s'), value: 'Ada' }), { attributes: { disabled: true } }),
          formRow('Notifications', el('glass-switch'), { attributes: { disabled: true } }),
        ]),
      },
      { name: 'macos', element: list({ platform: 'macos', variant: 'plain' }, nameRows()) },
      { name: 'ios RTL', element: list({ platform: 'ios', dir: 'rtl', lang: 'ar' }, nameRowsArabic()) },
    ]),
};

/** The metrics of each platform: iOS and macOS, with a label, a control, help and an error. */
export const Sizes: StoryObj = {
  render: () =>
    grid([
      { name: 'ios', element: list({ platform: 'ios' }, nameRows()) },
      { name: 'macos', element: list({ platform: 'macos', variant: 'plain' }, nameRows()) },
    ]),
};

/** Native controls: a text input, a select, a number input and a textarea-sized value. */
export const NativeControls: StoryObj = {
  render: () => {
    const select = el('select', { id: uid('n'), name: 'country' });
    for (const country of ['Netherlands', 'Australia', 'Japan']) select.append(el('option', {}, country));
    const rows = (): HTMLElement[] => [
      formRow('Name', input({ id: uid('n'), value: 'Ada' })),
      formRow('Country', select.cloneNode(true) as HTMLElement),
      formRow('Age', el('input', { id: uid('n'), type: 'number', value: '36' })),
    ];
    return grid([
      { name: 'ios', element: list({ platform: 'ios' }, rows()) },
      { name: 'macos', element: list({ platform: 'macos', variant: 'plain' }, rows()) },
    ]);
  },
};

/** Glass controls: a switch, a text field, a stepper and a slider. */
export const GlassControls: StoryObj = {
  render: () => {
    const rows = (): HTMLElement[] => [
      formRow('Notifications', el('glass-switch', { id: uid('g'), checked: true })),
      formRow('Nickname', el('glass-text-field', { id: uid('g'), placeholder: 'Optional' })),
      formRow('Quantity', el('glass-stepper', { id: uid('g'), value: '2' })),
      formRow('Volume', el('glass-slider', { id: uid('g'), value: '40' })),
    ];
    return grid([
      { name: 'ios', element: list({ platform: 'ios' }, rows()) },
      { name: 'macos', element: list({ platform: 'macos', variant: 'plain' }, rows()) },
    ]);
  },
};

/** Several rows in a grouped list with a section header, an icon in the leading slot and help text. */
export const GroupedList: StoryObj = {
  render: () => {
    register();
    const withIcon = formRow('Alerts', el('glass-switch', { id: uid('l'), checked: true }), { help: 'Banners and sounds.' });
    const icon = el('glass-tabler-icon', {}, undefined, 'leading');
    (icon as HTMLElement & { icon: unknown }).icon = tablerBell;
    withIcon.prepend(icon);
    return grid([
      {
        name: 'ios inset-grouped',
        element: list({ platform: 'ios', style: 'inline-size: 400px;' }, [section('Profile', [
          formRow('Name', input({ id: uid('l'), value: 'Ada' })),
          formRow('Email', input({ id: uid('l'), value: 'ada@example.com' })),
          withIcon,
          formRow('Volume', el('glass-slider', { id: uid('l'), value: '60' })),
        ])]),
      },
      { name: 'macos plain', element: list({ platform: 'macos', variant: 'plain' }, nameRows()) },
    ]);
  },
};

/** A narrow width: a long label wraps, and the control goes under the label when they do not fit side by side. */
export const Narrow: StoryObj = {
  render: () => {
    const rows = (): HTMLElement[] => [
      formRow('A long label that needs more than one line', input({ id: uid('w'), value: 'Value' })),
      formRow('Short', input({ id: uid('w'), value: 'Value' })),
      formRow('Another rather long label for a wide control', el('glass-text-field', { id: uid('w'), value: 'A longer value', 'clear-label': 'Clear text' })),
    ];
    return grid([
      { name: 'ios 220px', element: list({ platform: 'ios', style: 'inline-size: 220px;' }, rows()) },
      { name: 'macos 220px', element: list({ platform: 'macos', variant: 'plain', style: 'inline-size: 220px;' }, rows()) },
    ]);
  },
};

/** Right-to-left text: the label sits on the right, the control on the left. */
export const RightToLeft: StoryObj = {
  render: () =>
    grid([
      {
        name: 'ios RTL',
        element: list({ platform: 'ios', dir: 'rtl', lang: 'ar' }, [...nameRowsArabic(), formRow('الإشعارات', el('glass-switch', { id: uid('r') }))]),
      },
      { name: 'macos RTL', element: list({ platform: 'macos', variant: 'plain', dir: 'rtl', lang: 'ar' }, nameRowsArabic()) },
    ]),
};
