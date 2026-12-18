// Bundled and loaded in a real browser by toggle-bases.test.ts. Two throwaway components that use the opt-in toggle of
// GlassButtonBase and the radio type and label helper of GlassToggleInputBase, the way the real components will.
import { html } from 'lit';
import { property } from 'lit/decorators.js';
import { define, GlassButtonBase, GlassToggleInputBase } from '../../packages/core/src/index';

export class GlassTestToggle extends GlassButtonBase {
  static tagName = 'glass-test-toggle';
  protected static override toggleProperty = 'pressed';

  /** Turns the toggle capability on. */
  @property({ type: Boolean })
  accessor toggling = false;

  /** Default state (the `pressed` attribute). */
  @property({ attribute: 'pressed', type: Boolean })
  accessor defaultPressed = false;

  get pressed(): boolean {
    return this.toggleOn;
  }

  set pressed(next: boolean) {
    this.setToggleOn(next);
  }

  protected override get togglable(): boolean {
    return this.toggling;
  }

  protected override get toggleDefault(): boolean {
    return this.defaultPressed;
  }

  protected override render() {
    return this.renderButton(html`<slot></slot>`);
  }
}

export class GlassTestRadio extends GlassToggleInputBase {
  static tagName = 'glass-test-radio';

  protected override render() {
    return html`${this.renderInput({ type: 'radio' })}${this.renderLabel()}`;
  }

  /** The group is every radio with the same name in the same root. */
  protected override userChecked(checked: boolean): void {
    if (!checked || !this.name) return;
    for (const other of (this.getRootNode() as ParentNode).querySelectorAll<GlassTestRadio>('glass-test-radio')) {
      if (other !== this && other.name === this.name) other.uncheckQuietly();
    }
  }
}

declare global {
  interface Window {
    GlassTestToggle: typeof GlassTestToggle;
    GlassTestRadio: typeof GlassTestRadio;
    defineToggleFixtures: () => void;
    /** For the "set before define" test: defines the toggle only. */
    defineTestToggle: () => void;
  }
}

window.GlassTestToggle = GlassTestToggle;
window.GlassTestRadio = GlassTestRadio;
window.defineToggleFixtures = () => define(GlassTestToggle, GlassTestRadio);
window.defineTestToggle = () => define(GlassTestToggle);
