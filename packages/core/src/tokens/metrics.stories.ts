import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { css, html, type TemplateResult } from 'lit';
import { define } from '../define';
import { GlassElement, type GlassPlatform } from '../glass-element';
import {
  CONTROL_ALIASES,
  DERIVED_RADII,
  FONT_FAMILIES,
  HIT_TARGETS,
  RADII,
  SIZES,
  SPACING,
  TARGET_GAPS,
  TEXT_STYLES,
  WIDTHS,
  type MetricPlatform,
} from './metrics';

type DemoSection = 'type' | 'spacing' | 'radius' | 'size' | 'width';

const meta: Meta = { title: 'Foundations/Type, spacing and size tokens' };
export default meta;

type Story = StoryObj;

/**
 * Story-only element: it shows every metric token of one platform inside its shadow root,
 * so the tokens come from the real `GlassElement` styles. It is registered by the story, never by the library.
 */
class GlassMetricsDemo extends GlassElement {
  static tagName = 'glass-metrics-demo';

  static override styles = css`
    :host {
      display: block;
      padding: 12px;
      background: var(--glass-color-background);
      color: var(--glass-color-label);
      font: 12px/1.4 var(--glass-font-sans);
    }
    h3 {
      margin: 12px 0 4px;
      font-size: 12px;
    }
    .row {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 2px 0;
    }
    .name {
      flex: none;
      width: 230px;
    }
    .value {
      flex: none;
    }
    .sample {
      white-space: nowrap;
    }
    .bar {
      flex: none;
      height: 8px;
      background: var(--glass-color-accent);
    }
    .box {
      flex: none;
      width: 56px;
      height: 56px;
      background: var(--glass-color-fill);
      border: 1px solid var(--glass-color-accent);
    }
    .concentric {
      flex: none;
      box-sizing: border-box;
      display: flex;
      width: 120px;
      height: 80px;
      background: var(--glass-color-fill);
    }
    .inner {
      flex: 1;
      background: var(--glass-color-accent);
    }
    .hit {
      flex: none;
      background: var(--glass-color-accent);
    }
    .line {
      flex: none;
      width: 120px;
      height: 14px;
      box-sizing: border-box;
      border-style: solid;
      border-color: var(--glass-color-accent);
      border-width: 0;
    }
  `;

  /** Shows the platform name and the number the data holds for it. */
  #value(platform: MetricPlatform, number: number): string {
    return `${platform} ${number}`;
  }

  /** Which part to show: `type`, `spacing`, `radius` or `size`. */
  static override properties = { section: { type: String } };
  declare section: DemoSection;

  constructor() {
    super();
    this.section = 'type';
  }

  protected override render(): TemplateResult {
    const platform: GlassPlatform = this.resolvedPlatform;
    const title = html`<h3>${platform === 'ios' ? 'iOS' : 'macOS'}</h3>`;
    switch (this.section) {
      case 'spacing':
        return html`${title}${this.#spacing(platform)}`;
      case 'radius':
        return html`${title}${this.#radii(platform)}`;
      case 'size':
        return html`${title}${this.#sizes(platform)}`;
      case 'width':
        return html`${title}${this.#widths(platform)}`;
      default:
        return html`${title}${this.#type(platform)}`;
    }
  }

  #type(platform: GlassPlatform): TemplateResult {
    return html`
      <h3>Font families</h3>
      ${FONT_FAMILIES.map(
        (f) => html`<div class="row">
          <span class="name">--glass-font-${f.name}</span>
          <span class="sample" style="font-family: var(--glass-font-${f.name})">The quick brown fox</span>
        </div>`,
      )}
      <h3>Text styles</h3>
      ${TEXT_STYLES.map((style) => {
        const m = style[platform];
        const base = `--glass-font-${style.name}`;
        const emphasized = m.emphasizedWeight === undefined ? '' : ` / ${m.emphasizedWeight}`;
        return html`<div class="row">
          <span class="name">${base}-*</span>
          <span
            class="sample"
            style="font: var(${base}-weight) var(${base}-size) / var(${base}-line-height) var(--glass-font-sans); letter-spacing: var(${base}-tracking)"
            >${style.name}</span
          >
          <span class="value">${m.size}/${m.lineHeight}, ${m.weight}${emphasized}, ls ${m.tracking}</span>
        </div>`;
      })}
    `;
  }

  #spacing(platform: GlassPlatform): TemplateResult {
    return html`
      <h3>Spacing</h3>
      ${SPACING.map(
        (t) => html`<div class="row">
          <span class="name">--glass-space-${t.name}</span>
          <span class="bar" style="width: var(--glass-space-${t.name})"></span>
          <span class="value">${this.#value(platform, t[platform])}</span>
        </div>`,
      )}
      ${TARGET_GAPS.map(
        (t) => html`<div class="row">
          <span class="name">--glass-space-${t.name}</span>
          <span class="bar" style="width: var(--glass-space-${t.name})"></span>
          <span class="value">${t.value}</span>
        </div>`,
      )}
    `;
  }

  #radii(platform: GlassPlatform): TemplateResult {
    return html`
      <h3>Radii</h3>
      <div class="row">
        ${RADII.map(
          (t) => html`<div>
            <div class="box" style="border-radius: var(--glass-radius-${t.name})"></div>
            <div class="value">${t.name}<br />${t[platform]}</div>
          </div>`,
        )}
      </div>
      <h3>Concentric radii (outer minus padding)</h3>
      <div class="row">
        ${DERIVED_RADII.map((d) => {
          const outer = RADII.find((r) => r.name === d.outer)![platform];
          const padding = SPACING.find((s) => s.name === d.padding)![platform];
          return html`<div>
            <div
              class="concentric"
              style="border-radius: var(--glass-radius-${d.outer}); padding: var(--glass-space-${d.padding})"
            >
              <div class="inner" style="border-radius: var(--glass-radius-${d.name})"></div>
            </div>
            <div class="value">${d.name}: ${outer} - ${padding} = ${Math.max(0, outer - padding)}</div>
          </div>`;
        })}
      </div>
    `;
  }

  #widths(platform: GlassPlatform): TemplateResult {
    return html`
      <h3>Widths</h3>
      ${WIDTHS.map(
        (t) => html`<div class="row">
          <span class="name">--glass-width-${t.name}</span>
          <span class="line" style="border-top-width: var(--glass-width-${t.name})"></span>
          <span class="value">${this.#value(platform, t[platform])}</span>
        </div>`,
      )}
    `;
  }

  #sizes(platform: GlassPlatform): TemplateResult {
    return html`
      <h3>Sizes</h3>
      ${SIZES.map(
        (t) => html`<div class="row">
          <span class="name">--glass-size-${t.name}</span>
          <span class="bar" style="width: var(--glass-size-${t.name})"></span>
          <span class="value">${this.#value(platform, t[platform])}</span>
        </div>`,
      )}
      <h3>Control size aliases (medium)</h3>
      ${CONTROL_ALIASES.map(
        (base) => html`<div class="row">
          <span class="name">--glass-${base}</span>
          <span class="bar" style="width: var(--glass-${base})"></span>
          <span class="value">= ${base}-medium</span>
        </div>`,
      )}
      <h3>Hit target (by pointer, not platform)</h3>
      ${HIT_TARGETS.map(
        (t) => html`<div class="row">
          <span class="name">--glass-size-${t.name}</span>
          <span class="hit" style="width: var(--glass-size-${t.name}); height: var(--glass-size-${t.name})"></span>
          <span class="value">fine ${t.fine}, coarse ${t.coarse}</span>
        </div>`,
      )}
    `;
  }
}

const COLUMNS = html`<style>
  .columns {
    display: flex;
    flex-wrap: wrap;
  }
  .columns > * {
    flex: 1 1 520px;
  }
  .columns strong {
    color: var(--glass-color-label);
  }
</style>`;

function columns(section: DemoSection): TemplateResult {
  define(GlassMetricsDemo);
  return html`${COLUMNS}
    <div class="columns">
      <glass-metrics-demo platform="ios" section=${section}></glass-metrics-demo>
      <glass-metrics-demo platform="macos" section=${section}></glass-metrics-demo>
    </div>`;
}

/** Font families and the 11 text styles, iOS next to macOS. */
export const TypeTokens: Story = { name: 'Type tokens', render: () => columns('type') };

/** Spacing tokens and the gap between targets, iOS next to macOS. */
export const SpacingTokens: Story = { name: 'Spacing tokens', render: () => columns('spacing') };

/** Radii and concentric (outer minus padding) pairs, iOS next to macOS. */
export const RadiusTokens: Story = { name: 'Radius tokens', render: () => columns('radius') };

/** Sizes, control size aliases and hit targets, iOS next to macOS. */
export const SizeTokens: Story = { name: 'Size tokens', render: () => columns('size') };

/** Border, separator, stroke and focus-ring widths, iOS next to macOS. */
export const WidthTokens: Story = { name: 'Width tokens', render: () => columns('width') };

const SAMPLE = html`<p class="body">Body text, 17 pt on iOS</p>`;

class GlassTextSizingDemo extends GlassElement {
  static tagName = 'glass-text-sizing-demo';

  static override styles = css`
    :host {
      display: block;
      padding: 12px;
      background: var(--glass-color-background);
      color: var(--glass-color-label);
      font-family: var(--glass-font-sans);
    }
    p {
      margin: 0;
      font-size: var(--glass-font-body-size);
      line-height: var(--glass-font-body-line-height);
      letter-spacing: var(--glass-font-body-tracking);
    }
  `;

  protected override render(): TemplateResult {
    return SAMPLE;
  }
}

/**
 * The same body text, scalable and fixed, with the browser font size at 20px.
 * Scalable follows the browser (17 x 0.0625rem = 21.25px); fixed uses Apple's 17px.
 * The story sets the root font size while it is shown and restores it afterwards.
 * It never calls `configure()`: the fixed column sets `--glass-text-unit` on its own wrapper,
 * which is what `textSizing: 'fixed'` does on the document.
 */
export const TypeScalableAndFixed: Story = {
  name: 'Type scalable and fixed',
  beforeEach: () => {
    const root = document.documentElement;
    const previous = root.style.fontSize;
    root.style.fontSize = '20px';
    return () => {
      root.style.fontSize = previous;
    };
  },
  render: () => {
    define(GlassTextSizingDemo);
    return html`${COLUMNS}
      <div class="columns">
        <div>
          <strong>scalable (default), root 20px</strong>
          <glass-text-sizing-demo platform="ios"></glass-text-sizing-demo>
        </div>
        <div style="--glass-text-unit: 1px">
          <strong>fixed, root 20px</strong>
          <glass-text-sizing-demo platform="ios"></glass-text-sizing-demo>
        </div>
        <div style="--glass-text-scale: 1.5">
          <strong>scalable, textScale 1.5</strong>
          <glass-text-sizing-demo platform="ios"></glass-text-sizing-demo>
        </div>
      </div>`;
  },
};
