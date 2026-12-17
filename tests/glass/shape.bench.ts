// Times shapePath for a row of N members (rects 44 / 96 wide, 44 high, 4px gaps, k 48).
// Run by hand: `bun tests/glass/shape.bench.ts`. Not in any test list.
import { createShape, shapePath, type GlassShapeRect } from '../../packages/core/src/glass/shape';

/** A row of `n` members as shape rects, plus the area around them. */
export function row(n: number): { rects: GlassShapeRect[]; width: number; height: number } {
  const pad = 40;
  const rects: GlassShapeRect[] = [];
  let x = pad;
  for (let i = 0; i < n; i++) {
    const w = i % 3 ? 44 : 96;
    rects.push({ x, y: pad, w, h: 44, r: 22 });
    x += w + 4;
  }
  return { rects, width: x + pad, height: 44 + 2 * pad };
}

if (import.meta.main) {
  for (const n of [5, 30, 60]) {
    for (const quality of ['rest', 'moving'] as const) {
      const { rects, width, height } = row(n);
      const runs = 20;
      let chars = 0;
      for (let r = 0; r < 10; r++) shapePath(createShape(rects, 100 + r), width, height, quality); // warm up the JIT
      const times: number[] = [];
      for (let r = 0; r < runs; r++) {
        const t0 = performance.now();
        // A new k each run so the memo never hits.
        chars = shapePath(createShape(rects, 48 + r), width, height, quality).length;
        times.push(performance.now() - t0);
      }
      times.sort((a, b) => a - b);
      // The machine may be busy: the minimum is the cost, the median shows the noise.
      console.log(`n=${n} ${quality} min ${times[0]!.toFixed(2)} ms, median ${times[runs >> 1]!.toFixed(2)} ms, ${chars} chars`);
    }
  }
}
