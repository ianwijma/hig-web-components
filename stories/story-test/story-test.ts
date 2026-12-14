import { css, html, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { resolveSetting } from '../../packages/core/src/config/resolve';
import { GlassElement } from '../../packages/core/src/glass-element';

/** Reads a CSS channel property of the element. Empty or `initial` means the setting is at its default. */
function cssChannel(element: Element, property: string): string {
  const value = getComputedStyle(element).getPropertyValue(property).trim();
  return value === '' || value === 'initial' ? 'default' : value;
}

/** G3 carries `textSizing` as the text unit: unset is `scalable`, `fixed` writes a px unit. Shows the setting and its carrier value. */
function textSizing(unit: string): string {
  return unit === 'default' ? 'default' : `fixed (--glass-text-unit: ${unit})`;
}

/**
 * Test element of the story pattern (G20). It lives outside `src`, so it never ships.
 *
 * It renders a chip and a list of the resolved value of seven settings, so a browser check
 * can see that each toolbar item changes the setting live. The chip follows the accent
 * colour, the control height (platform and control size) and the body text style (text sizing).
 *
 * @tagname glass-story-test
 * @attr {string} label - Text of the chip.
 * @attr {boolean} disabled - Shows the chip as unavailable.
 * @attr {boolean} selected - Shows the chip as chosen.
 * @csspart chip - The chip.
 * @csspart settings - The list of resolved settings.
 */
export class GlassStoryTest extends GlassElement {
  static tagName = 'glass-story-test';

  static override styles = css`
    :host {
      display: inline-block;
      color: var(--glass-color-label);
      font: var(--glass-font-body-weight) var(--glass-font-footnote-size) / var(--glass-font-footnote-line-height) var(--glass-font-sans);
    }
    .chip {
      display: inline-flex;
      align-items: center;
      box-sizing: border-box;
      block-size: var(--glass-size-control-height);
      padding-inline: var(--glass-space-control-inline);
      border: var(--glass-width-stroke) solid var(--glass-color-accent);
      border-radius: var(--glass-radius-capsule);
      background: color-mix(in srgb, var(--glass-color-accent) 20%, var(--glass-color-background));
      color: var(--glass-color-label);
      font: var(--glass-font-body-weight) var(--glass-font-body-size) / var(--glass-font-body-line-height) var(--glass-font-sans);
    }
    :host([selected]) .chip {
      background: color-mix(in srgb, var(--glass-color-accent) 45%, var(--glass-color-background));
      font-weight: var(--glass-font-body-weight-emphasized);
    }
    :host([disabled]) .chip {
      border-style: dashed;
      background: var(--glass-color-background-secondary);
    }
    dl {
      display: grid;
      grid-template-columns: max-content max-content;
      gap: 0 var(--glass-space-content);
      margin: var(--glass-space-control-block) 0 0;
    }
    dt,
    dd {
      margin: 0;
    }
    dt {
      font-weight: var(--glass-font-body-weight-emphasized);
    }
  `;

  /** Text of the chip. */
  @property()
  accessor label = '';

  /** Shows the chip as unavailable. */
  @property({ type: Boolean, reflect: true })
  accessor disabled = false;

  /** Shows the chip as chosen. */
  @property({ type: Boolean, reflect: true })
  accessor selected = false;

  protected override render(): TemplateResult {
    const rows: [string, string][] = [
      ['platform', `${resolveSetting(this, 'platform')} (resolved ${this.resolvedPlatform})`],
      ['controlSize', this.resolvedControlSize],
      ['renderer', resolveSetting(this, 'renderer')],
      ['glassLevel', resolveSetting(this, 'glassLevel')],
      ['motion', resolveSetting(this, 'motion')],
      ['colorScheme', cssChannel(this, '--glass-color-scheme')],
      ['accent', cssChannel(this, '--glass-accent')],
      ['textSizing', textSizing(cssChannel(this, '--glass-text-unit'))],
    ];
    return html`<span class="chip" part="chip">${this.label}</span>
      <dl part="settings">
        ${rows.map(([name, value]) => html`<dt>${name}</dt><dd>${value}</dd>`)}
      </dl>`;
  }
}
