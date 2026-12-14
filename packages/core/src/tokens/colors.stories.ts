import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html, type TemplateResult } from 'lit';
import { GlassConfig } from '../components/config/config';
import { define } from '../define';
import {
  ACCENT_COLORS,
  ACCENT_TOKEN,
  BACKGROUND_COLORS,
  FILL_COLORS,
  GRAY_COLORS,
  LABEL_COLORS,
} from './colors';

const meta: Meta = { title: 'Foundations/Colour tokens' };
export default meta;

type Story = StoryObj;

const STYLES = html`<style>
  .panel {
    display: block;
    padding: 12px;
    background: var(--glass-color-background);
    color: var(--glass-color-label);
    font: 12px/1.4 system-ui, sans-serif;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
    margin: 0 0 8px;
  }
  .swatch {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 190px;
  }
  .chip {
    flex: none;
    width: 28px;
    height: 20px;
    border: 1px solid var(--glass-color-label-tertiary);
    border-radius: 4px;
  }
  .panels {
    display: flex;
    flex-wrap: wrap;
  }
  .panels > * {
    flex: 1 1 420px;
  }
  h3 {
    margin: 4px 0;
    font-size: 12px;
  }
</style>`;

function swatch(name: string): TemplateResult {
  return html`<div class="swatch">
    <span class="chip" style="background: var(--glass-color-${name})"></span>--glass-color-${name}
  </div>`;
}

function group(title: string, names: readonly string[]): TemplateResult {
  return html`<h3>${title}</h3>
    <div class="row">${names.map(swatch)}</div>`;
}

function panel(scheme: 'light' | 'dark'): TemplateResult {
  return html`<glass-config class="panel" color-scheme=${scheme}>
    <h3>${scheme}</h3>
    ${group('Accents', ACCENT_COLORS.map((c) => c.name))} ${group('Grays', GRAY_COLORS.map((c) => c.name))}
    ${group('Labels', LABEL_COLORS.map((c) => c.name))} ${group('Fills', FILL_COLORS.map((c) => c.name))}
    ${group('Backgrounds', BACKGROUND_COLORS.map((c) => c.name))} ${group('Accent', [ACCENT_TOKEN])}
  </glass-config>`;
}

/** Every colour token in light and dark, side by side. */
export const LightAndDark: Story = {
  name: 'Light and dark',
  render: () => {
    define(GlassConfig);
    return html`${STYLES}
      <div class="panels">${panel('light')}${panel('dark')}</div>`;
  },
};

function accentArea(label: string): TemplateResult {
  return html`<div class="swatch">
    <span class="chip" style="background: var(--glass-color-accent)"></span>${label}
  </div>`;
}

/** The accent setting: default, browser, custom, and the nearest area wins. */
export const AccentLevels: Story = {
  name: 'Accent levels',
  render: () => {
    define(GlassConfig);
    return html`${STYLES}
      <glass-config class="panel">
        ${accentArea('default (apple-blue)')}
        <glass-config accent="browser" class="panel">${accentArea('accent="browser"')}</glass-config>
        <glass-config accent="#c2185b" class="panel">${accentArea('accent="#c2185b"')}</glass-config>
        <glass-config accent="#2e7d32" class="panel">
          ${accentArea('outer accent="#2e7d32"')}
          <glass-config accent="apple-blue" class="panel">${accentArea('nested accent="apple-blue" (nearest wins)')}</glass-config>
        </glass-config>
      </glass-config>`;
  },
};
