// Bundled and loaded in a real browser by suggestion-list.test.ts. Test only, never part of the library.
import { css, html, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import {
  define,
  GlassElement,
  SuggestionListController,
  suggestionListStyles,
  type GlassSuggestion,
  type GlassSuggestionFilter,
} from '../../packages/core/src/index';

/** A field with a text input and a suggestion list over its `<option>` children. */
export class GlassSuggestionTest extends GlassElement {
  static tagName = 'glass-suggestion-test';

  static override styles = [
    css`
      :host {
        display: block;
        inline-size: 240px;
      }
      input {
        inline-size: 100%;
        box-sizing: border-box;
      }
    `,
    suggestionListStyles,
  ];

  /** `prefix` (default) or `none`. */
  @property()
  accessor filter: GlassSuggestionFilter = 'prefix';

  /** Turns the list off, like a disabled field. */
  @property({ type: Boolean })
  accessor off = false;

  /** What the host was told, in order: `accept:<value>` and `clear`. */
  readonly log: string[] = [];

  readonly list = new SuggestionListController(this, {
    input: () => this.renderRoot.querySelector('input'),
    anchor: () => this.renderRoot.querySelector('input'),
    filter: () => this.filter,
    enabled: () => !this.off,
    accept: (suggestion: GlassSuggestion) => {
      this.log.push(`accept:${suggestion.value}`);
      const input = this.renderRoot.querySelector('input')!;
      input.value = suggestion.label;
    },
    clear: () => {
      this.log.push('clear');
      this.renderRoot.querySelector('input')!.value = '';
    },
  });

  protected override render(): TemplateResult {
    return html`<input aria-label="Fruit" />${this.list.render()}`;
  }
}

const api = {
  defineAll: () => define(GlassSuggestionTest),
};

declare global {
  interface Window {
    glassSuggestion: typeof api;
  }
}

window.glassSuggestion = api;
