import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { define } from '../../packages/core/src/define';
import { GlassModalTest } from './modal-test';
import { GlassPopoverTest } from './popover-test';

const meta: Meta = {
  title: 'Internal/Modal test',
  component: 'glass-modal-test',
  tags: ['autodocs'],
};
export default meta;

const page = 'padding: 24px; background: var(--glass-color-background); color: var(--glass-color-label); min-height: 240px;';

/** A button opens a native modal dialog. Esc and the Close button close it, the Guard toggle blocks `cancel`. */
export const Modal: StoryObj = {
  // The opener is a Tab stop, so the story carries the `focusable` tag (G21).
  tags: ['focusable'],
  render: () => {
    define(GlassModalTest, GlassPopoverTest);
    return html`<div style=${page}><glass-modal-test></glass-modal-test></div>`;
  },
};

/** The modal shown open. It opens by script after the story renders. */
export const Open: StoryObj = {
  // The modal takes focus on load, so the keyboard spec (G21) skips this story. See keyboard.spec.ts.
  tags: ['keyboard-exempt'],
  render: () => {
    define(GlassModalTest, GlassPopoverTest);
    const root = document.createElement('div');
    root.setAttribute('style', page);
    root.innerHTML = '<glass-modal-test></glass-modal-test>';
    const modal = root.querySelector<GlassModalTest>('glass-modal-test')!;
    // The modal can only open once it is connected and rendered.
    requestAnimationFrame(() => requestAnimationFrame(() => void modal.modal.show()));
    return root;
  },
};
