// The documented Lit adapter instead of our own host: <tanstack-chart> with the default SVG renderer (no motion()).
import { defineChart, barY, lineY, areaY } from '@tanstack/charts';
import { scaleBand } from '@tanstack/charts/scales/band';
import { scaleLinear } from '@tanstack/charts/scales/linear';
import { defineChartElement } from '@tanstack/lit-charts';

defineChartElement();
export const bars = defineChart({
  svgAnimation: { duration: 500, easing: 'ease-out' },
  marks: [barY([{ i: 0, v: 1 }], { x: 'i', y: 'v', radius: [6, 6, 0, 0] })],
  scales: { x: { scale: () => scaleBand<number>().padding(0.42) }, y: { scale: scaleLinear().domain([0, 12000]), side: 'right', grid: true } },
});
export const line = defineChart({
  marks: [areaY([{ x: 1, y: 1 }], { x: 'x', y: 'y' }), lineY([{ x: 1, y: 1 }], { x: 'x', y: 'y' })],
  scales: { x: { scale: scaleLinear().domain([1, 30]) }, y: { scale: scaleLinear().domain([40, 100]), side: 'right', grid: true } },
});
