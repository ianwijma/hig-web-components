// Test element for the manifest check (G22). Never registered. Its JSDoc uses every kind of
// public API the manifest must carry. Read by tests/manifest/manifest.test.ts, not shipped.
import { html } from 'lit';
import { property, state } from 'lit/decorators.js';
import { GlassElement } from '../../../packages/core/src/glass-element';

const INTERNAL_LINK = Symbol('internal link');

/**
 * A test element that documents every kind of public API.
 *
 * @tagname glass-manifest-test
 * @slot - The main content.
 * @slot icon - An icon before the content.
 * @csspart base - The outer box.
 * @csspart label - The text label.
 * @cssprop {<length>} --glass-manifest-test-gap - Space between icon and content.
 * @cssstate busy - Set while the element is busy.
 * @fires change - The value changed by user action (native event, re-dispatched).
 * @fires glass-manifest-test-signal - No native event reports a signal.
 */
export class GlassManifestTest extends GlassElement {
  static tagName = 'glass-manifest-test';

  /** Text shown in the label part. */
  @property({ reflect: true })
  accessor label = '';

  /** Whether the element is active. Present means true. */
  @property({ type: Boolean, reflect: true })
  accessor active = false;

  /** Highest count shown. */
  @property({ type: Number, attribute: 'max-count' })
  accessor maxCount = 3;

  /** Items to show. Property only, because an array has no attribute form. */
  @property({ attribute: false })
  accessor items: readonly string[] = [];

  /** Clears the label and the items. */
  reset(): void {
    this.label = '';
    this.items = [];
  }

  // Internal state. Not public API, so none of these may reach the manifest.
  @state()
  accessor pending = 0;

  _cache = 0;

  _refresh(): void {
    this._cache++;
  }

  /** @internal A member keyed by a symbol is the internal link between glass components (S01); it is not API either. */
  get [INTERNAL_LINK](): number {
    return this._cache;
  }

  set [INTERNAL_LINK](value: number) {
    this._cache = value;
  }

  protected override render() {
    return html`<div part="base"><slot name="icon"></slot><span part="label">${this.label}</span><slot></slot></div>`;
  }
}
