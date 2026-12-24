// Bundled and loaded in a real browser by navigation-browser.test.ts. Test only, never part of the library.
import { css, html, type TemplateResult } from 'lit';
import { configure, define, GlassConfig, GlassElement, resetConfig } from '../../packages/core/src/index';
import { NavigationStack, type NavigationChange } from '../../packages/core/src/navigation/navigation-stack';
import { RestoreRegistry } from '../../packages/core/src/navigation/restore-state';

/** A host with a navigation stack. It records the changes, the swipe callbacks and the glass-push/pop events. */
export class GlassNavTest extends GlassElement {
  static tagName = 'glass-nav-test';

  static override styles = css`
    :host {
      display: block;
      inline-size: 400px;
      block-size: 200px;
    }
  `;

  /** What `onNavigate` received, in order. */
  changes: NavigationChange[] = [];
  /** Progress and phase of every back swipe callback. */
  swipes: [number, string][] = [];
  /** `glass-push` and `glass-pop` events that reached the host. */
  fired: { type: string; detail: NavigationChange; bubbles: boolean; composed: boolean }[] = [];
  /** The `data-glass-nav` value seen inside `onNavigate`. */
  marks: (string | undefined)[] = [];
  /** A value that the restore hook saves. */
  value = 'first';
  /** What the restore hook was asked to put back. */
  restored: string[] = [];
  /** The `data-glass-nav` value seen inside the restore hook (set while the view transition runs). */
  restoreMarks: (string | undefined)[] = [];

  readonly restore = new RestoreRegistry();

  readonly nav = new NavigationStack(this, {
    root: { key: 'root', title: 'Root' },
    restore: this.restore,
    // A test sets `window.glassNavEventsOff` before it mounts the host to try the `events: false` option.
    events: !window.glassNavEventsOff,
    // And `window.glassNavNoViewTransition` for the `viewTransition` option.
    viewTransition: () => !window.glassNavNoViewTransition,
    onNavigate: (change) => {
      this.changes.push(change);
      this.marks.push(document.documentElement.dataset.glassNav);
    },
    onBackSwipe: (progress, phase) => this.swipes.push([progress, phase]),
  });

  constructor() {
    super();
    this.restore.register('value', {
      save: () => this.value,
      restore: (state: string) => {
        this.restored.push(state);
        this.restoreMarks.push(document.documentElement.dataset.glassNav);
        this.value = state;
      },
    });
    for (const type of ['glass-push', 'glass-pop']) {
      this.addEventListener(type, (event) => {
        const custom = event as CustomEvent<NavigationChange>;
        this.fired.push({ type, detail: custom.detail, bubbles: custom.bubbles, composed: custom.composed });
      });
    }
  }

  protected override render(): TemplateResult {
    return html`<slot></slot>`;
  }
}

const api = {
  define: () => define(GlassConfig, GlassNavTest),
  configure,
  resetConfig,
};

declare global {
  interface Window {
    glassNav: typeof api;
    __defineCalls: number;
    __matchMediaCalls: number;
    __rafCalls: number;
    __navListeners: number;
    __historyCalls: number;
    glassNavEventsOff?: boolean;
    glassNavNoViewTransition?: boolean;
  }
}

window.glassNav = api;
