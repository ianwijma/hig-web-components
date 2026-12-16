import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { define } from '../../packages/core/src/define';
import { GlassPopoverTest } from './popover-test';

const meta: Meta = {
  title: 'Internal/Popover test',
  component: 'glass-popover-test',
  tags: ['autodocs'],
};
export default meta;

const page = 'padding: 80px 24px; background: var(--glass-color-background); color: var(--glass-color-label); min-height: 240px;';

// Plain buttons with token colours, so they have contrast in the dark scheme too.
const button = 'background: var(--glass-color-fill); color: var(--glass-color-label); border: 1px solid var(--glass-color-label);';

/** A button that toggles a popover through `commandfor`. Light dismiss and Esc are native. Narrow the viewport for the sheet. */
export const Popover: StoryObj = {
  // The invoker is a Tab stop, so the story carries the `focusable` tag (G21).
  tags: ['focusable'],
  render: () => {
    define(GlassPopoverTest);
    return html`<div style=${page}>
      <button style=${button} commandfor="story-popover" command="toggle-popover">Open</button>
      <glass-popover-test id="story-popover">
        <p>Popover content</p>
        <button style=${button}>Inside</button>
      </glass-popover-test>
    </div>`;
  },
};

/** The popover shown open, in `manual` mode so it stays. The `autofocus` behaviour is covered by the browser test. */
export const Open: StoryObj = {
  // No `focusable` tag: the popover opens by script after the story renders. It has no `autofocus` element: that would
  // move focus into the popover on open, and the keyboard spec walks Tab from the page start, so forward and backward
  // would start from different places.
  render: () => {
    define(GlassPopoverTest);
    const root = document.createElement('div');
    root.setAttribute('style', page);
    root.innerHTML = `<button style="${button}" commandfor="story-open" command="toggle-popover">Open</button>
      <glass-popover-test id="story-open" popover-mode="manual">
        <p>Popover content</p>
        <button style="${button}">Inside</button>
      </glass-popover-test>`;
    const popover = root.querySelector<GlassPopoverTest>('glass-popover-test')!;
    // The story shows the popover open. It can only open once it is connected.
    requestAnimationFrame(() => requestAnimationFrame(() => popover.layer.show(root.querySelector('button')!)));
    return root;
  },
};
