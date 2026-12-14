// Approach 3: Chart.js (canvas). Tree-shaken registration. Motion: Chart.js only takes a named easing, so our
// spring curve is registered into its easing table (a workaround that mutates a helper export). Colours are JS values:
// every accent or dark change reads the CSS variables again and updates the chart.
import {
  BarController, BarElement, CategoryScale, Chart, Filler, LineController, LineElement, LinearScale, PointElement,
  type ChartConfiguration,
} from 'chart.js';
import { easingEffects } from 'chart.js/helpers';
import { SpikeBase } from './base';
import { BAR_MAX, LINE_MAX, LINE_MIN, data, reduceMotion, settleSeconds, springValue, token } from './store';

Chart.register(BarController, BarElement, LineController, LineElement, PointElement, CategoryScale, LinearScale, Filler);

// Our spring (spring.snappy) as a Chart.js easing: progress 0..1 over the token's settle time.
const SNAPPY = token('spring.snappy');
const SNAPPY_SECONDS = settleSeconds('spring.snappy');
(easingEffects as Record<string, (t: number) => number>).ourSpring = (p) =>
  springValue(SNAPPY, p * SNAPPY_SECONDS, 0, 1).value;

Chart.defaults.font.family = 'system-ui, -apple-system, sans-serif';
Chart.defaults.font.size = 11;

const yTicks = (step: number) => ({
  stepSize: step,
  padding: 8,
  callback: (v: string | number) => (Number(v) >= 1000 ? `${Number(v) / 1000}k` : String(v)),
});

export class SpikeChartJs extends SpikeBase {
  readonly label = 'Chart.js';
  readonly note = 'canvas, tree-shaken registration, our spring as named easing';

  #bars?: Chart;
  #line?: Chart;
  protected mountCharts(): void {
    this.#create();
  }

  #animation(stagger: boolean) {
    if (reduceMotion()) return false as const;
    return {
      duration: SNAPPY_SECONDS * 1000,
      easing: 'ourSpring' as never,
      delay: stagger ? (ctx: { dataIndex?: number; type: string }) => (ctx.type === 'data' ? (ctx.dataIndex ?? 0) * 40 : 0) : 0,
    };
  }

  #barConfig(stagger: boolean): ChartConfiguration<'bar'> {
    const c = this.palette();
    return {
      type: 'bar',
      data: {
        labels: data.bars.map((b) => b.label),
        datasets: [{
          data: data.bars.map((b) => b.value), backgroundColor: c.accent, borderRadius: { topLeft: 6, topRight: 6 },
          borderSkipped: false, barPercentage: 0.58, categoryPercentage: 1,
        }],
      },
      options: {
        responsive: true, maintainAspectRatio: false, animation: this.#animation(stagger),
        plugins: { legend: { display: false }, tooltip: { enabled: false } },
        scales: {
          x: { grid: { display: false }, border: { display: false }, ticks: { color: c.text } },
          y: {
            position: 'right', min: 0, max: BAR_MAX, border: { display: false },
            grid: { color: c.grid, drawTicks: false }, ticks: { color: c.text, ...yTicks(4000) },
          },
        },
      },
    };
  }

  #lineConfig(stagger: boolean): ChartConfiguration<'line'> {
    const c = this.palette();
    return {
      type: 'line',
      data: {
        labels: data.line.map((p) => p.x),
        datasets: [{
          data: data.line.map((p) => p.y), borderColor: c.accent, borderWidth: 2.5, pointRadius: 0, fill: 'start',
          cubicInterpolationMode: 'monotone', backgroundColor: (ctx) => this.#gradient(ctx.chart, c.accent),
        }],
      },
      options: {
        responsive: true, maintainAspectRatio: false, animation: this.#animation(stagger),
        plugins: { legend: { display: false }, tooltip: { enabled: false } },
        scales: {
          x: {
            grid: { display: false }, border: { display: false },
            ticks: { color: c.text, autoSkip: false, maxRotation: 0, callback: (_v, i) => ([0, 7, 14, 21, 28].includes(i) ? i + 1 : '') },
          },
          y: {
            position: 'right', min: LINE_MIN, max: LINE_MAX, border: { display: false },
            grid: { color: c.grid, drawTicks: false }, ticks: { color: c.text, ...yTicks(20) },
          },
        },
      },
    };
  }

  #gradient(chart: Chart, accent: string): CanvasGradient | string {
    const { ctx, chartArea } = chart;
    if (!chartArea) return accent;
    const g = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
    g.addColorStop(0, accent.replace('rgb(', 'rgba(').replace(')', ', 0.28)'));
    g.addColorStop(1, accent.replace('rgb(', 'rgba(').replace(')', ', 0)'));
    return g;
  }

  #create(): void {
    this.#bars?.destroy();
    this.#line?.destroy();
    this.barsEl.replaceChildren(document.createElement('canvas'));
    this.lineEl.replaceChildren(document.createElement('canvas'));
    this.#bars = new Chart(this.barsEl.firstElementChild as HTMLCanvasElement, this.#barConfig(true));
    this.#line = new Chart(this.lineEl.firstElementChild as HTMLCanvasElement, this.#lineConfig(true));
    this.fadeIn([this.barsEl, this.lineEl]);
  }

  protected onReplay(): void {
    this.#create();
  }

  protected onData(): void {
    this.#bars!.data.datasets[0].data = data.bars.map((b) => b.value);
    this.#line!.data.datasets[0].data = data.line.map((p) => p.y);
    this.#bars!.options.animation = this.#line!.options.animation = this.#animation(false);
    this.#bars!.update();
    this.#line!.update();
    this.fadeIn([this.barsEl, this.lineEl]);
  }

  protected onSettings(): void {
    // Canvas cannot read CSS variables: resolve them again and repaint.
    for (const chart of [this.#bars!, this.#line!]) {
      const c = this.palette();
      const ds = chart.data.datasets[0];
      const scales = chart.options.scales as Record<string, { ticks: { color: string }; grid?: { color?: string } }>;
      ds.backgroundColor = chart.config.type === 'bar' ? c.accent : (ctx: { chart: Chart }) => this.#gradient(ctx.chart, c.accent);
      if (chart.config.type === 'line') ds.borderColor = c.accent;
      scales.x.ticks.color = scales.y.ticks.color = c.text;
      scales.y.grid!.color = c.grid;
      // update('none') leaves bar elements on their old shared options, so a normal update is needed.
      chart.update();
    }
  }
}

customElements.define('spike-chartjs', SpikeChartJs);
