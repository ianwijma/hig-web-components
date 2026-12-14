// Shared shell of the four panels: a Lit element with a shadow root, our colour tokens adopted, the visible label,
// two chart containers, and the page events. Everything chart specific lives in the four panel files.
import { LitElement, css, html } from 'lit';
import { colorTokenStyles } from '../../../packages/core/src/tokens/colors.generated';
import { Spring, on, reduceMotion, token } from './store';

export interface Palette {
  accent: string;
  grid: string;
  text: string;
  textStrong: string;
}

export abstract class SpikeBase extends LitElement {
  static styles = [
    colorTokenStyles,
    css`
      :host {
        display: block;
        color: var(--glass-color-label);
        font: 13px/1.3 system-ui, -apple-system, 'Inter', sans-serif;
      }
      section {
        background: var(--glass-color-background-grouped-secondary);
        border-radius: 22px;
        padding: 18px 20px 14px;
      }
      h2 {
        margin: 0 0 2px;
        font: 600 15px/1.2 system-ui, -apple-system, sans-serif;
        letter-spacing: 0.01em;
      }
      h3 {
        margin: 12px 0 0;
        font: 600 12px/1.2 system-ui, -apple-system, sans-serif;
        color: var(--glass-color-label-secondary);
        text-transform: uppercase;
        letter-spacing: 0.04em;
      }
      .chart {
        position: relative;
        width: 100%;
        height: 170px;
      }
    `,
  ];

  /** Visible name of the approach. */
  abstract readonly label: string;
  /** One line under the name: how it renders. */
  abstract readonly note: string;

  protected barsEl!: HTMLElement;
  protected lineEl!: HTMLElement;
  protected ready = false;
  #off: Array<() => void> = [];

  /** Create the charts. Called once, after the first render. */
  protected abstract mountCharts(): void;
  /** Data changed (randomise). */
  protected abstract onData(): void;
  /** Play the enter animation again. */
  protected abstract onReplay(): void;
  /** Theme, accent or Reduce Motion changed. */
  protected abstract onSettings(): void;

  render() {
    return html`<section>
      <h2>${this.label}</h2>
      <div style="color: var(--glass-color-label-secondary); font-size: 12px">${this.note}</div>
      <h3>Daily steps</h3>
      <div class="chart" id="bars"></div>
      <h3>Heart rate, 30 days</h3>
      <div class="chart" id="line"></div>
    </section>`;
  }

  firstUpdated(): void {
    this.barsEl = this.renderRoot.querySelector('#bars') as HTMLElement;
    this.lineEl = this.renderRoot.querySelector('#line') as HTMLElement;
    this.mountCharts();
    this.ready = true;
  }

  connectedCallback(): void {
    super.connectedCallback();
    this.#off = [
      on('data', () => this.ready && this.onData()),
      on('replay', () => this.ready && this.onReplay()),
      on('settings', () => this.ready && this.onSettings()),
    ];
  }

  disconnectedCallback(): void {
    this.#off.forEach((off) => off());
    super.disconnectedCallback();
  }

  #fade = new Spring(1, token('fade'));
  #fadeRaf = 0;

  /**
   * Reduce Motion for libraries that cannot fade themselves (Q12): fade the chart containers with OUR `fade` token.
   * Without Reduce Motion it only makes sure they are fully visible.
   */
  protected fadeIn(els: HTMLElement[]): void {
    cancelAnimationFrame(this.#fadeRaf);
    const apply = () => els.forEach((el) => (el.style.opacity = String(this.#fade.value)));
    this.#fade.clamp = true;
    this.#fade.set(1);
    if (reduceMotion()) {
      this.#fade.set(0);
      this.#fade.retarget(1, token('fade'));
    }
    apply();
    let last = performance.now();
    const step = (now: number) => {
      const moving = this.#fade.advance((now - last) / 1000);
      last = now;
      apply();
      if (moving) this.#fadeRaf = requestAnimationFrame(step);
    };
    if (reduceMotion()) this.#fadeRaf = requestAnimationFrame(step);
  }

  /** Resolve a CSS colour expression (it may hold var() and light-dark()) to the rgb() the browser computes now. */
  protected resolveColor(expr: string): string {
    const probe = document.createElement('span');
    probe.style.color = expr;
    this.renderRoot.appendChild(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  }

  /** Colours for libraries that cannot read CSS variables themselves (canvas, or JS option objects). */
  protected palette(): Palette {
    return {
      accent: this.resolveColor('var(--glass-color-accent)'),
      grid: this.resolveColor('var(--glass-color-label-quaternary)'),
      text: this.resolveColor('var(--glass-color-label-secondary)'),
      textStrong: this.resolveColor('var(--glass-color-label)'),
    };
  }
}
