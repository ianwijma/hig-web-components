// Bundled and loaded in a real browser by card-base.test.ts. Test only, never part of the library.
import { html, type TemplateResult } from 'lit';
import { cardBaseStyles, configure, define, GlassCardBase, resetConfig } from '../../packages/core/src/index';

/** A concrete card that makes the protected members of the base visible. `fades` counts the cross-fades that ran. */
export class GlassCardTest extends GlassCardBase {
  static tagName = 'glass-card-test';

  static override styles = [cardBaseStyles];

  fades = 0;

  protected override render(): TemplateResult {
    return this.renderCard(html`<slot></slot>`);
  }

  protected override crossFade(): Promise<boolean> {
    this.fades += 1;
    return super.crossFade();
  }

  /** The radius the surface was given, in px. */
  get radiusPx(): number {
    return this.surfaceRadiusPx;
  }

  runCrossFade(): Promise<boolean> {
    return this.crossFade();
  }
}

const api = {
  configure,
  resetConfig,
  define: () => define(GlassCardTest),
};

declare global {
  interface Window {
    glassCardBase: typeof api;
  }
}

window.glassCardBase = api;
