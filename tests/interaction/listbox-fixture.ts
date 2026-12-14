// Bundled and loaded in a real browser by listbox.test.ts. Test only, never part of the library.
import { css, html } from 'lit';
import {
  CommandController,
  define,
  focusRingStyles,
  GlassConfig,
  GlassElement,
  ListboxController,
  RovingFocusController,
  setInvoker,
  type GlassOrientation,
} from '../../packages/core/src/index';

/** A listbox that uses the listbox controller. Items are slotted children, or `shadowItems` rendered in its shadow root. */
export class GlassListboxTest extends GlassElement {
  static tagName = 'glass-listbox-test';

  static override properties = {
    multiple: { type: Boolean, reflect: true },
    orientation: { type: String, reflect: true },
    wrap: { type: Boolean, reflect: true },
    shadowItems: { attribute: false },
    scroller: { type: Boolean },
  };

  static override styles = [
    css`
      :host {
        display: flex;
        flex-direction: column;
      }
      :host([orientation='horizontal']),
      :host([orientation='both']) {
        flex-direction: row;
      }
      [role='option'] {
        padding: 6px 12px;
      }
      ::slotted([role='option']) {
        padding: 6px 12px;
      }
    `,
    focusRingStyles,
  ];

  declare multiple: boolean;
  declare orientation: GlassOrientation;
  declare wrap: boolean;
  declare shadowItems: string[] | undefined;
  declare scroller: boolean;

  readonly listbox = new ListboxController(this, {
    items: () => this.#items(),
    orientation: () => this.orientation,
    wrap: () => this.wrap,
    multiple: () => this.multiple,
  });

  /** Native events that reached the host, in order. */
  events: string[] = [];

  constructor() {
    super();
    this.multiple = false;
    this.orientation = 'vertical';
    this.wrap = false;
    for (const type of ['input', 'change']) this.addEventListener(type, () => this.events.push(type));
  }

  #items(): HTMLElement[] {
    return this.shadowItems
      ? [...(this.shadowRoot?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])]
      : [...this.children].filter((child): child is HTMLElement => child instanceof HTMLElement && child.getAttribute('role') === 'option');
  }

  protected override willUpdate(): void {
    this.internals.role = 'listbox';
    this.internals.ariaMultiSelectable = String(this.multiple);
    this.internals.ariaLabel = 'Test list';
    this.internals.ariaOrientation = this.orientation === 'horizontal' ? 'horizontal' : 'vertical';
  }

  protected override render() {
    if (this.shadowItems) {
      return html`${this.shadowItems.map((label) => html`<div role="option">${label}</div>`)}`;
    }
    // With `scroller` the slot sits in a scroll area inside the shadow root.
    if (this.scroller) return html`<div style="height:100px;overflow:auto;display:flex;flex-direction:column"><slot></slot></div>`;
    return html`<slot></slot>`;
  }
}

/** A group that uses roving focus alone, with its own key handling and no listbox on top. Items are slotted children. */
export class GlassRovingTest extends GlassElement {
  static tagName = 'glass-roving-test';

  readonly roving = new RovingFocusController(this, {
    items: () => [...this.children].filter((child): child is HTMLElement => child instanceof HTMLElement),
  });

  protected override render() {
    return html`<slot></slot>`;
  }
}

/** A target for `commandfor`. `--open` opens it, `--close` closes it, `--toggle` flips it. */
export class GlassCommandTest extends GlassElement {
  static tagName = 'glass-command-test';

  static override properties = { open: { type: Boolean, reflect: true } };

  declare open: boolean;

  /** Commands received, in order. */
  received: string[] = [];

  readonly commands = new CommandController(this, {
    commands: {
      '--open': (event) => this.#run(event, true),
      '--close': (event) => this.#run(event, false),
      '--toggle': (event) => this.#run(event, !this.open),
    },
  });

  constructor() {
    super();
    this.open = false;
  }

  #run(event: Event, open: boolean): void {
    this.received.push((event as Event & { command: string }).command);
    this.open = open;
    this.setCustomState('open', open);
  }

  protected override render() {
    return html`<slot></slot>`;
  }
}

const api = {
  define: () => define(GlassConfig, GlassListboxTest, GlassCommandTest, GlassRovingTest),
  setInvoker,
};

declare global {
  interface Window {
    glassListbox: typeof api;
    __defineCalls: number;
    __matchMediaCalls: number;
    __listenerCalls: string[];
    __importing: boolean;
    __dispatched: string[];
  }
}

window.glassListbox = api;
