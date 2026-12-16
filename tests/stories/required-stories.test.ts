import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const COMPONENTS = join(import.meta.dir, '../../packages/core/src/components');
const REQUIRED = ['Default', 'States', 'Sizes'] as const;

/** Components that are exempt from the Default, States and Sizes stories, by folder name, with the reason. */
const ALLOWED: Record<string, string> = {
  'svg-icon': 'Extra component for icons of other sets (G5-4). Its stories (MixedSets, RightToLeft) show the mix; no states or sizes of its own yet.',
};

/** Names a story file exports as `export const Name`. */
function exportedStories(file: string): string[] {
  return [...readFileSync(file, 'utf8').matchAll(/^export const (\w+)\b/gm)].map((match) => match[1]!);
}

/** Component folders that have a stories file, with the stories they export. */
function storyFiles(): Map<string, string[]> {
  const found = new Map<string, string[]>();
  for (const entry of readdirSync(COMPONENTS, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const file = join(COMPONENTS, entry.name, `${entry.name}.stories.ts`);
    try {
      found.set(entry.name, exportedStories(file));
    } catch {
      // No stories file in this folder (for example `config`).
    }
  }
  return found;
}

const missing = (exported: string[]) => REQUIRED.filter((name) => !exported.includes(name));

test('every component with a stories file exports Default, States and Sizes', () => {
  const failures: string[] = [];
  for (const [folder, exported] of storyFiles()) {
    if (folder in ALLOWED) continue;
    const absent = missing(exported);
    if (absent.length > 0) failures.push(`${folder}: missing ${absent.join(', ')}`);
  }
  expect(failures).toEqual([]);
});

test('the allow-list holds only components that still lack a required story', () => {
  const files = storyFiles();
  for (const folder of Object.keys(ALLOWED)) {
    const exported = files.get(folder);
    expect(exported, `${folder} has no stories file: remove it from ALLOWED`).toBeDefined();
    expect(missing(exported!).length, `${folder} now has every story: remove it from ALLOWED`).toBeGreaterThan(0);
  }
});
