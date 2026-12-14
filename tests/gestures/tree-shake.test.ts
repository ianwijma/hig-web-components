// An app that does not use the gesture helpers must not ship them, and one that uses a single helper
// must not ship the others (D: Q24, no module-level side effects).
import { expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

async function bundle(fixture: string): Promise<string> {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL(fixture, import.meta.url)), formats: ['es'], fileName: 'out' },
      rolldownOptions: { external: [/^lit(\/|$)/, /^lit-html(\/|$)/, /^lit-element(\/|$)/, /^@lit\//] },
    },
  });
  const result = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  return result.output
    .filter((chunk): chunk is Rollup.OutputChunk => chunk.type === 'chunk')
    .map((chunk) => chunk.code)
    .join('\n');
}

test('importing MotionController ships none of the gesture code', async () => {
  const code = await bundle('./tree-shake-motion.ts');
  expect(code).toContain('MotionController');
  for (const marker of ['lostpointercapture', 'RUBBER_BAND_COEFFICIENT', 'VELOCITY_WINDOW_MS', 'DragTracker', 'ArrowRight']) {
    expect(code).not.toContain(marker);
  }
});

test('importing rubberBand alone ships no DragTracker and no other gesture helper', async () => {
  const code = await bundle('./tree-shake-rubber-band.ts');
  expect(code).toContain('RUBBER_BAND_COEFFICIENT');
  for (const marker of ['lostpointercapture', 'DragTracker', 'VELOCITY_WINDOW_MS', 'ArrowRight', 'DECELERATION_RATE']) {
    expect(code).not.toContain(marker);
  }
});
