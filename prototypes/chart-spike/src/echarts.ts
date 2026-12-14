// Approach 4: Apache ECharts, tree-shaken (core + bar + line + grid + SVG renderer).
// Motion: ECharts takes a duration and an easing; zrender accepts an easing FUNCTION at runtime, so our spring curve
// is passed in even though the option type only lists names. Colours: written as CSS variables to see if the SVG
// renderer keeps them live (see docs/hig/14-chart-libraries.md section 7 for the result).
import * as echarts from 'echarts/core';
import { BarChart, LineChart } from 'echarts/charts';
import { GridComponent } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';
import { SpikeBase } from './base';
import { BAR_MAX, LINE_MAX, LINE_MIN, data, reduceMotion, settleSeconds, springValue, token } from './store';

echarts.use([BarChart, LineChart, GridComponent, SVGRenderer]);

const SNAPPY = token('spring.snappy');
const SNAPPY_MS = settleSeconds('spring.snappy') * 1000;
const spring = (p: number) => springValue(SNAPPY, p * (SNAPPY_MS / 1000), 0, 1).value;

const ACCENT = 'var(--glass-color-accent)';
const TEXT = 'var(--glass-color-label-secondary)';
const GRID = 'var(--glass-color-label-quaternary)';
const fmt = (v: number) => (v >= 1000 ? `${v / 1000}k` : String(v));

function base(stagger: boolean) {
  const off = reduceMotion();
  return {
    animation: !off,
    animationDuration: SNAPPY_MS,
    animationDurationUpdate: SNAPPY_MS,
    animationEasing: spring as never,
    animationEasingUpdate: spring as never,
    animationDelay: stagger ? (i: number) => i * 40 : 0,
    animationDelayUpdate: 0,
    grid: { left: 2, right: 38, top: 8, bottom: 22 },
    textStyle: { fontFamily: 'system-ui, -apple-system, sans-serif', fontSize: 11 },
  };
}

const yAxis = (min: number, max: number, interval: number) => ({
  type: 'value' as const, position: 'right' as const, min, max, interval,
  axisLine: { show: false }, axisTick: { show: false },
  axisLabel: { color: TEXT, formatter: fmt, margin: 10, fontSize: 11 },
  splitLine: { lineStyle: { color: GRID, width: 1 } },
});

function barOption(stagger: boolean) {
  return {
    ...base(stagger),
    xAxis: {
      type: 'category' as const, data: data.bars.map((b) => b.label),
      axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: TEXT, interval: 0, fontSize: 11 },
    },
    yAxis: yAxis(0, BAR_MAX, 4000),
    series: [{
      type: 'bar' as const, data: data.bars.map((b) => b.value), barWidth: '58%',
      itemStyle: { color: ACCENT, borderRadius: [6, 6, 0, 0] },
    }],
  };
}

function lineOption(stagger: boolean) {
  return {
    ...base(stagger),
    animationDelay: 0,
    xAxis: {
      type: 'category' as const, data: data.line.map((p) => p.x), boundaryGap: false,
      axisLine: { show: false }, axisTick: { show: false },
      axisLabel: { color: TEXT, interval: 0, fontSize: 11, formatter: (v: string) => (['1', '8', '15', '22', '29'].includes(v) ? v : '') },
    },
    yAxis: yAxis(LINE_MIN, LINE_MAX, 20),
    series: [{
      type: 'line' as const, data: data.line.map((p) => p.y), smooth: true, showSymbol: false,
      lineStyle: { width: 2.5, color: ACCENT, cap: 'round' as const },
      // A gradient fade needs colour stops that zrender parses itself, which a CSS variable is not. Flat fill instead.
      areaStyle: { color: ACCENT, opacity: 0.16 },
    }],
  };
}

export class SpikeECharts extends SpikeBase {
  readonly label = 'Apache ECharts';
  readonly note = 'tree-shaken, SVG renderer, our spring curve as easing function';

  #bars?: echarts.ECharts;
  #line?: echarts.ECharts;

  protected mountCharts(): void {
    new ResizeObserver(() => {
      this.#bars?.resize();
      this.#line?.resize();
    }).observe(this.barsEl);
    this.#create();
  }

  #create(): void {
    this.#bars?.dispose();
    this.#line?.dispose();
    const opts = { renderer: 'svg' as const, height: 170 };
    this.#bars = echarts.init(this.barsEl, undefined, opts);
    this.#line = echarts.init(this.lineEl, undefined, opts);
    this.#bars.setOption(barOption(true));
    this.#line.setOption(lineOption(true));
    this.fadeIn([this.barsEl, this.lineEl]);
  }

  protected onReplay(): void {
    this.#create();
  }

  protected onData(): void {
    this.#bars!.setOption(barOption(false));
    this.#line!.setOption(lineOption(false));
    this.fadeIn([this.barsEl, this.lineEl]);
  }

  protected onSettings(): void {
    // Colours are CSS variable strings in the SVG: nothing to redo (checked in the results).
  }
}

customElements.define('spike-echarts', SpikeECharts);
