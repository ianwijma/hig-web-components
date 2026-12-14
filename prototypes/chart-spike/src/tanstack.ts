// Approach 2: TanStack Charts. Definitions from @tanstack/charts, rendered with its optional spring renderer motion()
// fed OUR stiffness, damping and mass (from our motion tokens through toPhysical).
//
// The <tanstack-chart> element of @tanstack/lit-charts cannot take a renderer: its toHostOptions() always sets
// `renderer` to a plain SVG renderer. So this panel mounts the framework-neutral host (mountChartRenderer) into a
// container that our own Lit element owns. See docs/hig/14-chart-libraries.md section 7.
import { css } from 'lit';
import { areaY, barY, d3Curve, defineChart, lineY } from '@tanstack/charts';
import { mountChartRenderer } from '@tanstack/charts/renderer';
import { motion } from '@tanstack/charts/motion';
import { motionLite } from '@tanstack/charts/motion/lite';
import { scaleBand } from '@tanstack/charts/scales/band';
import { scaleLinear } from '@tanstack/charts/scales/linear';
import { curveMonotoneX } from 'd3-shape';
import { SpikeBase } from './base';
import { BAR_MAX, LINE_MAX, LINE_MIN, data, reduceMotion, settleSeconds, token } from './store';
import { toPhysical } from '../../../packages/core/src/motion/spring';

type Host = ReturnType<typeof mountChartRenderer<any>>;

const ACCENT = 'var(--glass-color-accent)';
const GRID = { stroke: 'var(--glass-color-label-quaternary)', strokeWidth: 1, strokeOpacity: 1 };
const LABELS = { fontSize: 11, opacity: 1 };
const theme = {
  foreground: 'var(--glass-color-label)',
  muted: 'var(--glass-color-label-secondary)',
  grid: 'var(--glass-color-label-quaternary)',
  background: 'transparent',
};
const label = (t: number) => (t >= 1000 ? `${t / 1000}k` : String(t));

function barsDefinition() {
  const rows = data.bars.map((b, i) => ({ i, value: b.value }));
  return defineChart({
    theme,
    marks: [barY(rows, { x: 'i', y: 'value', key: 'i', fill: ACCENT, radius: [6, 6, 0, 0] })],
    scales: {
      x: {
        scale: () => scaleBand<number>().padding(0.42),
        axis: { line: false, ticks: { size: 0, format: (v: number) => data.bars[v].label }, tickLabels: LABELS },
      },
      y: {
        scale: scaleLinear().domain([0, BAR_MAX]),
        side: 'right',
        grid: GRID,
        axis: { line: false, ticks: { size: 0, values: [0, 4000, 8000, 12000], format: label }, tickLabels: LABELS },
      },
    },
  });
}

function lineDefinition() {
  const curve = d3Curve(curveMonotoneX);
  return defineChart({
    theme,
    gradients: [
      {
        id: 'area',
        x1: 0, y1: 0, x2: 0, y2: 1,
        stops: [
          { offset: 0, color: ACCENT, opacity: 0.28 },
          { offset: 1, color: ACCENT, opacity: 0 },
        ],
      },
    ],
    marks: [
      areaY(data.line, { x: 'x', y: 'y', key: 'x', fill: 'url(#area)', curve, y1: LINE_MIN }),
      lineY(data.line, { x: 'x', y: 'y', key: 'x', stroke: ACCENT, strokeWidth: 2.5, curve }),
    ],
    scales: {
      x: {
        scale: scaleLinear().domain([1, 30]),
        axis: { line: false, ticks: { size: 0, values: [1, 8, 15, 22, 29] }, tickLabels: LABELS },
      },
      y: {
        scale: scaleLinear().domain([LINE_MIN, LINE_MAX]),
        side: 'right',
        grid: GRID,
        axis: { line: false, ticks: { size: 0, values: [40, 60, 80, 100] }, tickLabels: LABELS },
      },
    },
    clip: true,
  });
}

export class SpikeTanStack extends SpikeBase {
  static styles = [
    ...SpikeBase.styles,
    css`
      .chart > div { height: 100%; }
    `,
  ];
  readonly label = 'TanStack Charts';
  readonly note = 'motion() spring renderer with our stiffness, damping, mass';

  #bars?: Host;
  #line?: Host;
  #mountedReduced = false;
  #opts: { height: number; initialWidth: number; renderer: ReturnType<typeof motion> } = undefined as never;

  protected mountCharts(): void {
    this.#mount();
  }

  /** Renderer choice: the spring renderer, or under Reduce Motion a whole-chart fade of our `fade` token's length. */
  #renderer(reduced: boolean) {
    if (reduced) {
      return motionLite({ duration: settleSeconds('fade') * 1000, easing: 'ease-out', respectReducedMotion: false });
    }
    const { stiffness, damping, mass } = toPhysical(token('spring.snappy'));
    return motion({ transition: { type: 'spring', stiffness, damping, mass }, respectReducedMotion: false });
  }

  #mount(): void {
    this.#bars?.destroy();
    this.#line?.destroy();
    const reduced = reduceMotion();
    this.#mountedReduced = reduced;
    this.#opts = { height: 170, initialWidth: 600, renderer: this.#renderer(reduced) };
    this.#bars = mountChartRenderer(this.barsEl, { ...this.#opts, definition: barsDefinition(), ariaLabel: 'Daily steps' });
    this.#line = mountChartRenderer(this.lineEl, { ...this.#opts, definition: lineDefinition(), ariaLabel: 'Heart rate' });
  }

  protected onReplay(): void {
    this.#mount();
  }

  protected onData(): void {
    // Under Reduce Motion the lite renderer would still tween positions, so remount to get the fade instead.
    if (reduceMotion() || this.#mountedReduced) {
      this.#mount();
      return;
    }
    this.#bars!.update({ ...this.#opts, definition: barsDefinition(), ariaLabel: 'Daily steps' });
    this.#line!.update({ ...this.#opts, definition: lineDefinition(), ariaLabel: 'Heart rate' });
  }

  protected onSettings(): void {
    // Colours are CSS variables inside the SVG: nothing to redo.
  }
}

customElements.define('spike-tanstack', SpikeTanStack);
