import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { css, html, type TemplateResult } from 'lit';
import { define } from '../define';
import { GlassElement } from '../glass-element';
import { CommandController } from './invoker';
import { FocusRingController, focusRingRule } from './focus-ring';
import type { GlassOrientation } from './key-map';
import { ListboxController } from './listbox';

const meta: Meta = {
  title: 'Foundations/Listbox',
};
export default meta;

type Story = StoryObj;

/**
 * Story-only element: a listbox over slotted `role="option"` children, driven by `ListboxController`. It is
 * registered by the story, never by the library. The host sets `role="listbox"` through `ElementInternals`.
 */
class GlassListboxDemo extends GlassElement {
  static tagName = 'glass-listbox-demo';

  static override properties = {
    multiple: { type: Boolean, reflect: true },
    orientation: { type: String, reflect: true },
    wrap: { type: Boolean, reflect: true },
    label: { type: String },
  };

  static override styles = [
    css`
      :host {
        display: flex;
        flex-direction: column;
        gap: var(--glass-space-control-block-medium);
        min-inline-size: 160px;
        padding: 6px;
        border-radius: var(--glass-radius-control);
        background: var(--glass-color-fill-quaternary);
        color: var(--glass-color-label);
      }
      :host([orientation='horizontal']),
      :host([orientation='both']) {
        flex-direction: row;
        min-inline-size: 0;
      }
      ::slotted([role='option']) {
        cursor: pointer;
        padding-block: var(--glass-space-control-block-medium);
        padding-inline: var(--glass-space-control-inline-medium);
        border-radius: var(--glass-radius-control);
      }
      ::slotted([role='option'][aria-selected='true']) {
        background: color-mix(in srgb, var(--glass-color-accent) 25%, transparent);
      }
      ::slotted([role='option'][aria-disabled='true']) {
        cursor: default;
        color: var(--glass-color-label-secondary);
      }
    `,
    // The options are slotted, so the shadow-root `:focus-visible` rule of `focusRingStyles` cannot reach them.
    focusRingRule("::slotted([role='option']:focus-visible)"),
  ];

  readonly #focusRing = new FocusRingController(this, {
    onChange: (style) => this.setCustomState('focus-ring-apple', style === 'apple'),
  });

  declare multiple: boolean;
  declare orientation: GlassOrientation;
  declare wrap: boolean;
  declare label: string;

  readonly listbox = new ListboxController(this, {
    items: () => [...this.children].filter((child): child is HTMLElement => child.getAttribute('role') === 'option'),
    orientation: () => this.orientation,
    wrap: () => this.wrap,
    multiple: () => this.multiple,
  });

  constructor() {
    super();
    this.multiple = false;
    this.orientation = 'vertical';
    this.wrap = false;
    this.label = '';
  }

  protected override willUpdate(): void {
    this.internals.role = 'listbox';
    this.internals.ariaMultiSelectable = String(this.multiple);
    this.internals.ariaLabel = this.label;
    this.internals.ariaOrientation = this.orientation === 'horizontal' ? 'horizontal' : 'vertical';
  }

  protected override render(): TemplateResult {
    return html`<slot></slot>`;
  }
}

/**
 * Story-only target for `commandfor`. `--toggle` flips it, `--open` and `--close` set it. The state shows as the
 * `open` custom state and the label text.
 */
class GlassCommandDemo extends GlassElement {
  static tagName = 'glass-command-demo';

  static override properties = { open: { type: Boolean, reflect: true } };

  static override styles = css`
    :host {
      display: inline-block;
      padding-block: var(--glass-space-control-block-medium);
      padding-inline: var(--glass-space-control-inline-medium);
      border-radius: var(--glass-radius-control);
      background: var(--glass-color-fill-quaternary);
      color: var(--glass-color-label);
    }
    :host(:state(open)) {
      background: color-mix(in srgb, var(--glass-color-accent) 25%, transparent);
    }
  `;

  declare open: boolean;

  readonly commands = new CommandController(this, {
    commands: {
      '--open': () => this.#set(true),
      '--close': () => this.#set(false),
      '--toggle': () => this.#set(!this.open),
    },
  });

  constructor() {
    super();
    this.open = false;
  }

  #set(open: boolean): void {
    this.open = open;
    this.setCustomState('open', open);
  }

  protected override render(): TemplateResult {
    return html`${this.open ? 'Open' : 'Closed'}`;
  }
}

const frame =
  'display:flex;flex-direction:column;gap:12px;padding:12px;background:var(--glass-color-background);color:var(--glass-color-label);font:14px/1.4 var(--glass-font-sans)';

/**
 * Single selection. Tab lands on the first option, then Arrow keys, Home and End move focus and select it, and
 * typing a letter jumps to the matching option. Selecting fires `input` then `change`, like a native `<select>`.
 */
export const Single: Story = {
  tags: ['focusable'],
  render: () => {
    define(GlassListboxDemo);
    return html`<div style=${frame}>
      <glass-listbox-demo label="Fruit">
        <div role="option" aria-selected="true">Apple</div>
        <div role="option">Banana</div>
        <div role="option">Cherry</div>
        <div role="option">Grape</div>
      </glass-listbox-demo>
    </div>`;
  },
};

/**
 * Multiple selection with two options preselected and one disabled. Space toggles, Shift+Arrow extends, Shift+Space
 * selects a range, and Control (Command on Apple) with A selects all.
 */
export const Multiple: Story = {
  tags: ['focusable'],
  render: () => {
    define(GlassListboxDemo);
    return html`<div style=${frame}>
      <glass-listbox-demo multiple label="Toppings">
        <div role="option" aria-selected="true">Cheese</div>
        <div role="option">Mushrooms</div>
        <div role="option" aria-selected="true">Olives</div>
        <div role="option" aria-disabled="true">Anchovies</div>
        <div role="option">Peppers</div>
      </glass-listbox-demo>
    </div>`;
  },
};

/** A horizontal listbox in a left-to-right row and a right-to-left row. In right-to-left, ArrowLeft moves forward. */
export const Horizontal: Story = {
  tags: ['focusable'],
  render: () => {
    define(GlassListboxDemo);
    const row = (dir: 'ltr' | 'rtl', items: string[]): TemplateResult => html`
      <div dir=${dir} style="display:flex;align-items:center;gap:12px">
        <span style="inline-size:40px">${dir}</span>
        <glass-listbox-demo orientation="horizontal" label=${`Size ${dir}`}>
          ${items.map(
            (item, index) => html`<div role="option" aria-selected=${index === 1 ? 'true' : 'false'}>${item}</div>`,
          )}
        </glass-listbox-demo>
      </div>
    `;
    return html`<div style=${frame}>
      ${row('ltr', ['Small', 'Medium', 'Large'])} ${row('rtl', ['صغير', 'متوسط', 'كبير'])}
    </div>`;
  },
};

/**
 * Invokers. The first button uses the native `commandfor` and `command="--toggle"` on a custom element that has a
 * `CommandController`. The second uses `command="toggle-popover"` on a native popover, with no library code.
 */
export const Invoker: Story = {
  tags: ['focusable'],
  render: () => {
    define(GlassCommandDemo);
    // Native buttons keep the UA colours, which fail contrast on the themed background in dark mode (WebKit).
    const button = 'color:var(--glass-color-label);background:var(--glass-color-fill-quaternary)';
    return html`<div style=${frame}>
      <div style="display:flex;align-items:center;gap:12px">
        <button type="button" style=${button} commandfor="glass-story-command" command="--toggle">Toggle</button>
        <glass-command-demo id="glass-story-command"></glass-command-demo>
      </div>
      <div style="display:flex;align-items:center;gap:12px">
        <button type="button" style=${button} commandfor="glass-story-popover" command="toggle-popover">Popover</button>
        <div id="glass-story-popover" popover style="padding:12px">Native popover</div>
      </div>
    </div>`;
  },
};
