// The Vue wrapper output (packages/vue/src/components.ts) is gitignored, so every Vue test generates it first.
// One run per process; the same run is shared by every caller.
import { resolve } from 'node:path';

const root = resolve(import.meta.dir, '../..');
let done: Promise<void> | undefined;

export function generateVueWrappers(): Promise<void> {
  done ??= (async () => {
    const proc = Bun.spawn([process.execPath, 'scripts/wrappers/build.ts', '--only', 'vue'], { cwd: root, stdout: 'pipe', stderr: 'pipe' });
    const [code, err] = await Promise.all([proc.exited, new Response(proc.stderr).text()]);
    if (code !== 0) throw new Error(`wrapper generation failed (${code}): ${err}`);
  })();
  return done;
}
