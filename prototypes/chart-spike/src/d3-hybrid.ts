// Approach 1: D3 hybrid. d3-scale and d3-shape for maths only, our own Lit + SVG rendering,
// motion from OUR spring solver and OUR motion tokens, fade under Reduce Motion.
import { css, render, svg, html } from 'lit';
import { scaleBand, scaleLinear } from 'd3-scale';
import { area, curveMonotoneX, line } from 'd3-shape';
import { SpikeBase } from './base';
import { BAR_MAX, LINE_MAX, LINE_MIN, Spring, data, reduceMotion, token } from './store';

const H = 170;
const M = { top: 8, right: 38, bottom: 22, left: 2 };
const STAGGER = 0.04;

/** Rounded top corners only, the Swift Charts bar shape. */
function barPath(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.min(r, w / 2, h);
  if (h <= 0) return '';
  return `M${x},${y + h}V${y + rr}A${rr},${rr} 0 0 1 ${x + rr},${y}H${x + w - rr}A${rr},${rr} 0 0 1 ${x + w},${y + rr}V${y + h}Z`;
}

export class SpikeD3 extends SpikeBase {
  static styles = [
    ...SpikeBase.styles,
    css`
      svg { display: block; overflow: visible; }
      .grid { stroke: var(--glass-color-label-quaternary); stroke-width: 1; }
      .tick { fill: var(--glass-color-label-secondary); font-size: 11px; }
      .bar { fill: var(--glass-color-accent); }
      .stroke { fill: none; stroke: var(--glass-color-accent); stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; }
      .stop { stop-color: var(--glass-color-accent); }
    `,
  ];
  readonly label = 'D3 hybrid';
  readonly note = 'd3-scale + d3-shape maths, own Lit + SVG, our spring solver';

  #barSprings: Spring[] = [];
  #barDelay: number[] = [];
  #reveal = new Spring(1, token('spring.smooth'));
  #morph = new Spring(1, token('spring.smooth'));
  #fade = new Spring(1, token('fade'));
  #from: number[] = [];
  #to: number[] = [];
  #elapsed = 0;
  #last = 0;
  #raf = 0;
  #width = 600;

  protected mountCharts(): void {
    this.#fade.clamp = true;
    new ResizeObserver(() => {
      this.#width = this.barsEl.clientWidth || 600;
      this.#draw();
    }).observe(this.barsEl);
    this.#width = this.barsEl.clientWidth || 600;
    this.onReplay();
  }

  protected onReplay(): void {
    const bars = data.bars;
    this.#barSprings = bars.map((b) => new Spring(0, token('spring.snappy'), b.value));
    this.#barDelay = bars.map((_, i) => i * STAGGER);
    this.#from = this.#to = data.line.map((p) => p.y);
    this.#reveal.set(0);
    this.#reveal.retarget(1, token('spring.smooth'));
    this.#morph.set(1);
    this.#start();
  }

  protected onData(): void {
    this.#barSprings.forEach((s, i) => s.retarget(data.bars[i].value, token('spring.smooth')));
    this.#barDelay = this.#barDelay.map(() => 0);
    this.#from = this.#to.map((to, i) => this.#from[i] + (to - this.#from[i]) * this.#morph.value);
    this.#to = data.line.map((p) => p.y);
    this.#morph.set(0);
    this.#morph.retarget(1, token('spring.smooth'));
    this.#start();
  }

  protected onSettings(): void {
    // Accent and dark are CSS variables in the SVG styles: nothing to do except Reduce Motion.
    this.#draw();
  }

  #start(): void {
    this.#elapsed = 0;
    this.#last = performance.now();
    if (reduceMotion()) {
      // Reduce Motion (Q12): no movement. Land on the end state and fade it in.
      this.#barSprings.forEach((s) => s.set(s.target));
      this.#reveal.set(1);
      this.#morph.set(1);
      this.#fade.set(0);
      this.#fade.retarget(1, token('fade'));
    } else {
      this.#fade.set(1);
    }
    cancelAnimationFrame(this.#raf);
    this.#raf = requestAnimationFrame(this.#tick);
  }

  #tick = (now: number): void => {
    const dt = Math.min((now - this.#last) / 1000, 0.1);
    this.#last = now;
    this.#elapsed += dt;
    let moving = false;
    this.#barSprings.forEach((s, i) => {
      if (this.#elapsed >= this.#barDelay[i]) moving = s.advance(dt) || moving;
      else moving = true;
    });
    moving = this.#reveal.advance(dt) || moving;
    moving = this.#morph.advance(dt) || moving;
    moving = this.#fade.advance(dt) || moving;
    this.#draw();
    if (moving) this.#raf = requestAnimationFrame(this.#tick);
  };

  #draw(): void {
    const W = this.#width;
    const bottom = H - M.bottom;
    render(this.#bars(W, bottom), this.barsEl);
    render(this.#line(W, bottom), this.lineEl);
  }

  #grid(W: number, y: (v: number) => number, ticks: number[]) {
    return ticks.map(
      (t) => svg`<line class="grid" x1=${M.left} x2=${W - M.right + 4} y1=${y(t)} y2=${y(t)} />
        <text class="tick" x=${W - M.right + 10} y=${y(t)} dy="0.32em">${t >= 1000 ? `${t / 1000}k` : t}</text>`,
    );
  }

  #bars(W: number, bottom: number) {
    const x = scaleBand<number>().domain([0, 1, 2, 3, 4, 5, 6]).range([M.left, W - M.right]).padding(0.42);
    const y = scaleLinear().domain([0, BAR_MAX]).range([bottom, M.top]);
    return html`<svg width=${W} height=${H} role="img" aria-label="Daily steps bar chart">
      <g style="opacity:${this.#fade.value}">
        ${this.#grid(W, y, [0, 4000, 8000, 12000])}
        ${this.#barSprings.map((s, i) => {
          const top = y(Math.max(s.value, 0));
          return svg`<path class="bar" d=${barPath(x(i)!, top, x.bandwidth(), bottom - top, 6)} />
            <text class="tick" x=${x(i)! + x.bandwidth() / 2} y=${H - 5} text-anchor="middle">${data.bars[i].label}</text>`;
        })}
      </g>
    </svg>`;
  }

  #line(W: number, bottom: number) {
    const x = scaleLinear().domain([1, 30]).range([M.left + 6, W - M.right - 6]);
    const y = scaleLinear().domain([LINE_MIN, LINE_MAX]).range([bottom, M.top]);
    const m = this.#morph.value;
    const pts = this.#to.map((to, i) => ({ x: i + 1, y: this.#from[i] + (to - this.#from[i]) * m }));
    const path = line<{ x: number; y: number }>().x((p) => x(p.x)).y((p) => y(p.y)).curve(curveMonotoneX)(pts) ?? '';
    const fill = area<{ x: number; y: number }>().x((p) => x(p.x)).y0(bottom).y1((p) => y(p.y)).curve(curveMonotoneX)(pts) ?? '';
    const clip = M.left + (W - M.left) * Math.min(1, Math.max(0, this.#reveal.value));
    return html`<svg width=${W} height=${H} role="img" aria-label="Heart rate line chart">
      <defs>
        <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
          <stop class="stop" offset="0" stop-opacity="0.28" />
          <stop class="stop" offset="1" stop-opacity="0" />
        </linearGradient>
        <clipPath id="reveal"><rect x="0" y="-4" width=${clip} height=${H + 8} /></clipPath>
      </defs>
      <g style="opacity:${this.#fade.value}">
        ${this.#grid(W, y, [40, 60, 80, 100])}
        ${[1, 8, 15, 22, 29].map((d) => svg`<text class="tick" x=${x(d)} y=${H - 5} text-anchor="middle">${d}</text>`)}
        <g clip-path="url(#reveal)">
          <path d=${fill} fill="url(#fill)" />
          <path class="stroke" d=${path} />
        </g>
      </g>
    </svg>`;
  }
}

customElements.define('spike-d3', SpikeD3);
